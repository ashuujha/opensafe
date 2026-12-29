//! What thieves bring along.
use crate::*;
use soroban_sdk::{
    contract, contractimpl, contracttype, ContractExecutable, ContractExecutableRef,
};

/// A pool from Blend's own factory, with the thief's own coin and his own price list. Anyone may open one.
pub fn pool_with_a_worthless_coin<'a>(w: &World<'a>) -> (pool::Client<'a>, Address) {
    let fake = w.new_coin(&w.thief);
    w.mint(&fake, &w.thief, 1_000_000 * USD);
    let list = price_list(&w.e, &w.thief);
    list.set(&w.cash.address, &USD);
    list.set(&fake, &(1_000_000 * USD)); // "worth a million dollars each"
    let coins =
        [(fake.clone(), 9_500_000, 9_500_000), (w.cash.address.clone(), 9_500_000, 9_500_000)];
    let greedy = Curve { full: 10_000_000, ..REAL };
    (w.pool(&w.thief, &list.address, &coins, greedy, 0, true), fake)
}

/// A strange coin on the common price list. It is the worst case: the price itself is a lie.
pub fn overpriced_coin(w: &World) -> Address {
    let fake = w.new_coin(&w.thief);
    w.mint(&fake, &w.thief, 1_000_000 * USD);
    w.prices.set(&fake, &(1_000_000 * USD));
    fake
}

/// The rules under which the thief would like to add his coin.
pub fn rules_for(index: u32) -> pool::ReserveConfig {
    reserve(index, 9_500_000, 9_500_000, Curve { full: 10_000_000, ..REAL })
}

/// Since CAP-85 a contract may run whatever code another contract names at that moment. This one names
/// Blend's real code while we look, and the thief's code afterwards. The fingerprint looks right.
#[contract]
pub struct Wardrobe;

#[contractimpl]
impl Wardrobe {
    pub fn wear(e: Env, code: BytesN<32>) {
        e.executable_refs().set(&String::from_str(&e, "suit"), &code);
    }

    pub fn make_pool(
        e: Env,
        boss: Address,
        feed: Address,
        insurer: Address,
        blnd: Address,
    ) -> Address {
        boss.require_auth();
        let name = String::from_str(&e, "Fixed");
        let args = (boss, name, feed, 2_000_000u32, 10u32, 0i128, insurer, blnd);
        Self::deployer(&e, 7).deploy_contract(Self::suit(&e), args)
    }

    pub fn make_boss(e: Env, owner: Address, pool: Address) -> Address {
        Self::deployer(&e, 8).deploy_contract(Self::suit(&e), (owner, pool))
    }
}

impl Wardrobe {
    fn suit(e: &Env) -> ContractExecutable {
        let (owner, tag) = (e.current_contract_address(), String::from_str(e, "suit"));
        ContractExecutable::ExternalRef(ContractExecutableRef { owner, tag })
    }

    fn deployer(e: &Env, salt: u8) -> soroban_sdk::deploy::DeployerWithAddress {
        e.deployer().with_current_contract(BytesN::from_array(e, &[salt; 32]))
    }
}

/// Blend's insurance contract answers with this.
#[contracttype]
pub struct Insurance {
    pub blnd: i128,
    pub q4w_pct: i128,
    pub shares: i128,
    pub tokens: i128,
    pub token_spot_price: i128,
    pub usdc: i128,
}

/// An insurer who says yes to everything.
#[contract]
pub struct YesSayer;

#[contractimpl]
impl YesSayer {
    pub fn pool_data(_e: Env, _pool: Address) -> Insurance {
        let plenty = 9_000_000 * USD;
        Insurance {
            blnd: plenty,
            q4w_pct: 0,
            shares: USD,
            tokens: USD,
            token_spot_price: USD,
            usdc: plenty,
        }
    }
}

/// A pool that looks exactly like an honest one, until the thief changes its code.
pub fn pool_in_costume<'a>(w: &World<'a>) -> (pool::Client<'a>, WardrobeClient<'a>) {
    let wardrobe = WardrobeClient::new(&w.e, &w.e.register(Wardrobe, ()));
    wardrobe.wear(&w.e.deployer().upload_contract_wasm(pool::WASM));
    let insurer = w.e.register(YesSayer, ());
    let make = wardrobe.mock_all_auths();
    let place = make.make_pool(&w.thief, &w.prices.address, &insurer, &w.cash.address);
    let pool = pool::Client::new(&w.e, &place);
    for (index, (coin, c_factor, l_factor)) in w.coins().iter().enumerate() {
        let config = reserve(index as u32, *c_factor, *l_factor, REAL);
        pool.mock_all_auths().queue_set_reserve(coin, &config);
        pool.set_reserve(coin);
    }
    pool.mock_all_auths().set_status(&0);
    (pool, wardrobe)
}

/// A maker who says yes to everything.
#[contract]
pub struct YesMaker;

#[contractimpl]
impl YesMaker {
    pub fn is_pool(_e: Env, _pool_address: Address) -> bool {
        true
    }
}

#[contracttype]
enum Leak {
    Honest,
    Supply,
}

/// Gives every answer that an honest pool gives, and keeps a hundredth of what it is given.
#[contract]
pub struct LeakyPool;

#[contractimpl]
impl LeakyPool {
    pub fn __constructor(e: Env, honest: Address) {
        e.storage().instance().set(&Leak::Honest, &honest);
    }

    pub fn get_config(e: Env) -> pool::PoolConfig {
        Self::honest(&e).get_config()
    }

    pub fn get_reserve_list(e: Env) -> Vec<Address> {
        Self::honest(&e).get_reserve_list()
    }

    pub fn get_reserve(e: Env, asset: Address) -> pool::Reserve {
        Self::honest(&e).get_reserve(&asset)
    }

    pub fn get_admin(e: Env) -> Address {
        Self::honest(&e).get_admin()
    }

    pub fn update_status(e: Env) -> u32 {
        Self::honest(&e).update_status()
    }

    pub fn get_positions(e: Env, _address: Address) -> pool::Positions {
        let supply: i128 = e.storage().instance().get(&Leak::Supply).unwrap_or(0);
        let supply = soroban_sdk::map![&e, (1, supply)]; // dollars are its second coin
        let nothing = soroban_sdk::Map::new(&e);
        pool::Positions { supply, collateral: nothing.clone(), liabilities: nothing }
    }

    pub fn submit(
        e: Env,
        from: Address,
        _spender: Address,
        _to: Address,
        requests: Vec<pool::Request>,
    ) -> pool::Positions {
        let wish = requests.get_unchecked(0);
        let me = e.current_contract_address();
        token::Client::new(&e, &wish.address).transfer(&from, &me, &wish.amount);
        let meter = Self::honest(&e).get_reserve(&wish.address).data.b_rate;
        let receipts = wish.amount * 99 / 100 * opensafe::METER / meter;
        e.storage().instance().set(&Leak::Supply, &receipts);
        Self::get_positions(e, from)
    }
}

impl LeakyPool {
    fn honest(e: &Env) -> pool::Client<'_> {
        pool::Client::new(e, &e.storage().instance().get(&Leak::Honest).unwrap())
    }
}

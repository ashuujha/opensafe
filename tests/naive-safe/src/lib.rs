#![no_std]
//! The safe that everybody would write first, and so did we. Anyone may move the savings to a lender on
//! the owner's list, and the money is counted after every move. The tests in
//! `holes_in_the_simple_idea.rs` rob it in three ways, although the count is right every time.
use soroban_sdk::auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation};
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, token, vec, Address,
    Env, IntoVal, Symbol, Vec,
};

#[allow(clippy::too_many_arguments)]
pub mod pool {
    soroban_sdk::contractimport!(file = "../../vendor/blend/wasm/pool.wasm");
}

const SUPPLY: u32 = 0;
const WITHDRAW: u32 = 1;
const METER: i128 = 1_000_000_000_000;

#[contracttype]
#[derive(Clone)]
pub struct Setup {
    pub owner: Address,
    pub cash: Address,
    pub lenders: Vec<Address>,
    pub now: u32,
}

#[contracttype]
enum Key {
    Setup,
}

#[contracterror]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Undo {
    SavingsAreMissing = 1,
}

#[contract]
pub struct NaiveSafe;

#[contractimpl]
impl NaiveSafe {
    pub fn __constructor(e: Env, owner: Address, cash: Address, lenders: Vec<Address>) {
        let setup = Setup { owner, cash, lenders, now: 0 };
        e.storage().instance().set(&Key::Setup, &setup);
    }

    pub fn open(e: Env, amount: i128) {
        let setup = Self::setup(&e);
        setup.owner.require_auth();
        Self::put_in(&e, &setup, 0, amount);
    }

    pub fn savings(e: Env) -> i128 {
        let setup = Self::setup(&e);
        Self::worth(&e, &setup, setup.now)
    }

    /// Anyone may call this.
    pub fn carry(e: Env, to: u32) {
        let mut setup = Self::setup(&e);
        let me = e.current_contract_address();
        let before = Self::worth(&e, &setup, setup.now);
        let cash = token::Client::new(&e, &setup.cash);
        let had = cash.balance(&me);
        let everything = pool::Request {
            request_type: WITHDRAW,
            address: setup.cash.clone(),
            amount: i64::MAX as i128,
        };
        let from = setup.lenders.get_unchecked(setup.now);
        pool::Client::new(&e, &from).submit(&me, &me, &me, &vec![&e, everything]);
        Self::put_in(&e, &setup, to, cash.balance(&me) - had);
        if Self::worth(&e, &setup, to) + 1 < before {
            panic_with_error!(&e, Undo::SavingsAreMissing);
        }
        setup.now = to;
        e.storage().instance().set(&Key::Setup, &setup);
    }
}

impl NaiveSafe {
    fn setup(e: &Env) -> Setup {
        e.storage().instance().get(&Key::Setup).unwrap()
    }

    fn put_in(e: &Env, setup: &Setup, at: u32, amount: i128) {
        let me = e.current_contract_address();
        let place = setup.lenders.get(at).unwrap();
        let fetch = SubContractInvocation {
            context: ContractContext {
                contract: setup.cash.clone(),
                fn_name: Symbol::new(e, "transfer"),
                args: (me.clone(), place.clone(), amount).into_val(e),
            },
            sub_invocations: vec![e],
        };
        e.authorize_as_current_contract(vec![e, InvokerContractAuthEntry::Contract(fetch)]);
        let supply = pool::Request { request_type: SUPPLY, address: setup.cash.clone(), amount };
        pool::Client::new(e, &place).submit(&me, &me, &me, &vec![e, supply]);
    }

    fn worth(e: &Env, setup: &Setup, at: u32) -> i128 {
        let pool = pool::Client::new(e, &setup.lenders.get(at).unwrap());
        let cash = pool.get_reserve(&setup.cash);
        let ours = pool.get_positions(&e.current_contract_address()).supply;
        ours.get(cash.config.index).unwrap_or(0) * cash.data.b_rate / METER
    }
}

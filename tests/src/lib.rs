//! The world that the tests play in: Blend's own published chain code, a few pools, a bank that lends and
//! borrows, savers, helpers and thieves. Everything here is play money on a test ledger.
pub mod thieves;

pub use blend_contract_sdk::pool;
use blend_contract_sdk::testutils::default_reserve_config;
pub use blend_contract_sdk::testutils::BlendFixture;
pub use boss_maker::{BossMaker, BossMakerClient};
pub use naive_safe::{NaiveSafe, NaiveSafeClient};
pub use opensafe::{Books, Key, Limits, OpenSafe, OpenSafeClient, Refusal, Trusted};
pub use price_list::{PriceList, PriceListClient};
pub use soroban_sdk::testutils::{Address as _, BytesN as _, Ledger as _};
pub use soroban_sdk::{token, vec, Address, BytesN, Env, String, Vec};

#[cfg(feature = "wasm")]
mod opensafe_wasm {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/opensafe.wasm");
}
pub mod tied_boss {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/tied_boss.wasm");
}
pub mod thief_code {
    soroban_sdk::contractimport!(file = "../target/wasm32v1-none/release/thief_code.wasm");
}

pub const USD: i128 = 10_000_000;
pub const PERCENT: i128 = 100_000;
pub const DAY: u64 = 86_400;
pub const WEEK: u64 = 7 * DAY;
pub const MONTH: u64 = 30 * DAY;
/// "As much as there is."
pub const ALL: i128 = i64::MAX as i128;

// What a borrower or lender may ask of a Blend pool.
pub const SUPPLY: u32 = 0;
pub const WITHDRAW: u32 = 1;
pub const PLEDGE: u32 = 2;
pub const UNPLEDGE: u32 = 3;
pub const BORROW: u32 = 4;
pub const REPAY: u32 = 5;

/// How dear borrowing gets as a pool runs empty.
#[derive(Clone, Copy)]
pub struct Curve {
    pub base: u32,
    pub one: u32,
    pub two: u32,
    pub three: u32,
    pub util: u32,
    pub full: u32,
    pub react: u32,
}
/// The numbers that Blend's Fixed v2.1 pool uses for dollars on the main network.
pub const REAL: Curve = Curve {
    base: 300_000,
    one: 400_000,
    two: 1_200_000,
    three: 50_000_000,
    util: 8_000_000,
    full: 9_000_000,
    react: 20,
};
/// A pool that pays less.
pub const LOW: Curve = Curve { base: 100_000, one: 100_000, util: 7_000_000, ..REAL };

pub fn limits() -> Limits {
    Limits {
        most: 80 * PERCENT,
        step: 10 * PERCENT,
        room: 25 * PERCENT,
        margin: PERCENT / 2,
        floor: PERCENT / 2,
        fee: 10 * PERCENT,
        dear: 10_000_000,
        full: 9_500_000,
        cut: 3_000_000,
        week: WEEK,
        pay_lock: MONTH,
        roof: 1_000_000_000 * USD,
        rise: 0,
    }
}

/// A coin and how much may be borrowed against it and of it.
pub type CoinRule = (Address, u32, u32);

pub struct World<'a> {
    pub e: Env,
    /// The honest people: they make pools, insure them, and the safe knows them as bosses.
    pub team: Address,
    /// Lends and borrows as much as a test needs.
    pub bank: Address,
    pub thief: Address,
    pub cash: token::Client<'a>,
    pub xlm: token::Client<'a>,
    pub prices: PriceListClient<'a>,
    pub blend: BlendFixture<'a>,
    pub bosses: BossMakerClient<'a>,
    /// The yardstick of the safe. It pays less.
    pub first: pool::Client<'a>,
    /// Built by the same rules, and it pays more.
    pub good: pool::Client<'a>,
    pub safe: OpenSafeClient<'a>,
}

pub fn world<'a>() -> World<'a> {
    build(false)
}

/// Here somebody looked at the thief as a pool boss, on the first day, and believed him.
pub fn world_that_trusts_the_thief<'a>() -> World<'a> {
    build(true)
}

fn build<'a>(thief_is_trusted: bool) -> World<'a> {
    let e = Env::default();
    e.mock_all_auths();
    e.cost_estimate().budget().reset_unlimited();
    e.ledger().with_mut(|ledger| {
        ledger.timestamp = 1_798_000_000;
        ledger.sequence_number = 5_900_000;
        ledger.min_persistent_entry_ttl = 3_110_399;
        ledger.min_temp_entry_ttl = 17_280;
        ledger.max_entry_ttl = 3_110_400;
    });
    let (team, bank, thief) = (Address::generate(&e), Address::generate(&e), Address::generate(&e));
    let new_coin = || e.register_stellar_asset_contract_v2(team.clone()).address();
    let (blnd, cash, xlm) = (new_coin(), new_coin(), new_coin());
    let blend = BlendFixture::deploy(&e, &team, &blnd, &cash);
    e.cost_estimate().budget().reset_unlimited();
    let prices = price_list(&e, &team);
    prices.set(&cash, &USD);
    prices.set(&xlm, &(USD * 115 / 1000));
    mint(&e, &cash, &bank, 1_000_000_000 * USD);
    mint(&e, &xlm, &bank, 10_000_000_000 * USD);
    let (cash, xlm) = (token::Client::new(&e, &cash), token::Client::new(&e, &xlm));

    let coins =
        [(xlm.address.clone(), 7_500_000, 7_500_000), (cash.address.clone(), 9_500_000, 9_500_000)];
    let make = |curve| {
        let pool =
            make_pool(&e, &blend, &team, &team, &prices.address, &coins, curve, 2_000_000, true);
        let lent = if curve.base == LOW.base { 700_000 } else { 800_000 };
        lend(&pool, &bank, &cash, &xlm, 1_000_000, lent);
        pool
    };
    let (first, good) = (make(LOW), make(REAL));

    let boss_code = e.deployer().upload_contract_wasm(tied_boss::WASM);
    let bosses = BossMakerClient::new(&e, &e.register(BossMaker, (boss_code,)));
    let mut known = vec![&e, team.clone()];
    if thief_is_trusted {
        known.push_back(thief.clone());
    }
    let trusted = Trusted {
        makers: vec![&e, blend.pool_factory.address.clone()],
        bosses: known,
        boss_makers: vec![&e, bosses.address.clone()],
    };
    let safe = make_safe(&e, &team, &first.address, &cash.address, trusted, limits());
    World { e, team, bank, thief, cash, xlm, prices, blend, bosses, first, good, safe }
}

/// Makes a safe. From here on nobody has signed anything.
pub fn make_safe<'a>(
    e: &Env,
    creator: &Address,
    first: &Address,
    cash: &Address,
    trusted: Trusted,
    limits: Limits,
) -> OpenSafeClient<'a> {
    mint(e, cash, creator, USD);
    e.mock_all_auths_allowing_non_root_auth(); // the creator signs for the first dollar
    let args = (creator.clone(), first.clone(), cash.clone(), trusted, limits);
    #[cfg(not(feature = "wasm"))]
    let safe = e.register(OpenSafe, args);
    #[cfg(feature = "wasm")]
    let safe = e.register(opensafe_wasm::WASM, args);
    e.set_auths(&[]);
    OpenSafeClient::new(e, &safe)
}

pub fn price_list<'a>(e: &Env, owner: &Address) -> PriceListClient<'a> {
    let list = PriceListClient::new(e, &e.register(PriceList, (owner.clone(),)));
    list.mock_all_auths()
}

pub fn mint(e: &Env, coin: &Address, to: &Address, amount: i128) {
    token::StellarAssetClient::new(e, coin).mock_all_auths().mint(to, &amount);
}

/// A pool from Blend's real factory. An open one is insured with enough money.
#[allow(clippy::too_many_arguments)]
pub fn make_pool<'a>(
    e: &Env,
    blend: &BlendFixture,
    boss: &Address,
    insurer: &Address,
    feed: &Address,
    coins: &[CoinRule],
    curve: Curve,
    cut: u32,
    open: bool,
) -> pool::Client<'a> {
    let maker = blend.pool_factory.mock_all_auths();
    let (name, salt) = (String::from_str(e, "pool"), BytesN::<32>::random(e));
    let place = maker.deploy(boss, &name, &salt, feed, &cut, &10, &0);
    let pool = pool::Client::new(e, &place);
    for (index, (coin, c_factor, l_factor)) in coins.iter().enumerate() {
        let config = reserve(index as u32, *c_factor, *l_factor, curve);
        pool.mock_all_auths().queue_set_reserve(coin, &config);
        pool.set_reserve(coin);
    }
    if open {
        blend.backstop.mock_all_auths().deposit(insurer, &place, &(22_000 * USD));
        pool.mock_all_auths().set_status(&3);
        pool.update_status();
        assert_eq!(pool.get_config().status, 1);
    }
    pool
}

pub fn reserve(index: u32, c_factor: u32, l_factor: u32, curve: Curve) -> pool::ReserveConfig {
    pool::ReserveConfig {
        index,
        c_factor,
        l_factor,
        r_base: curve.base,
        r_one: curve.one,
        r_two: curve.two,
        r_three: curve.three,
        util: curve.util,
        max_util: curve.full,
        reactivity: curve.react,
        supply_cap: ALL,
        ..default_reserve_config()
    }
}

/// Asks a pool for something, signed. True if the pool did it.
pub fn request(pool: &pool::Client, who: &Address, wishes: &[(u32, &Address, i128)]) -> bool {
    let mut all = vec![&pool.env];
    for (request_type, coin, amount) in wishes {
        let address = (*coin).clone();
        all.push_back(pool::Request { request_type: *request_type, address, amount: *amount });
    }
    matches!(pool.mock_all_auths().try_submit(who, who, who, &all), Ok(Ok(_)))
}

/// The bank brings savings and borrows, in dollars, so that the pool pays something.
pub fn lend(
    pool: &pool::Client,
    bank: &Address,
    cash: &token::Client,
    xlm: &token::Client,
    savings: i128,
    loans: i128,
) {
    let wishes = [
        (SUPPLY, &cash.address, savings * USD),
        (PLEDGE, &xlm.address, loans * 20 * USD),
        (BORROW, &cash.address, loans * USD),
    ];
    assert!(request(pool, bank, &wishes));
}

impl<'a> World<'a> {
    pub fn pass(&self, seconds: u64) {
        self.e.ledger().with_mut(|ledger| {
            ledger.timestamp += seconds;
            ledger.sequence_number += (seconds / 5) as u32;
        });
    }

    pub fn days(&self, days: u64) {
        self.pass(days * DAY);
    }

    /// Everybody watches: both honest places get a reading every week.
    pub fn weeks(&self, weeks: u64) {
        for _ in 0..weeks {
            self.note_both();
            self.days(7);
        }
        self.note_both();
    }

    fn note_both(&self) {
        self.safe.note(&self.first.address);
        self.safe.note(&self.good.address);
    }

    pub fn stranger(&self) -> Address {
        Address::generate(&self.e)
    }

    pub fn mint(&self, coin: &Address, to: &Address, amount: i128) {
        mint(&self.e, coin, to, amount);
    }

    pub fn rich(&self, dollars: i128) -> Address {
        let who = self.stranger();
        self.mint(&self.cash.address, &who, dollars * USD);
        who
    }

    pub fn saver(&self, dollars: i128) -> Address {
        let who = self.rich(dollars);
        self.safe.mock_all_auths().join(&who, &(dollars * USD), &who);
        who
    }

    /// The coins of the honest places.
    pub fn coins(&self) -> [CoinRule; 2] {
        [
            (self.xlm.address.clone(), 7_500_000, 7_500_000),
            (self.cash.address.clone(), 9_500_000, 9_500_000),
        ]
    }

    pub fn new_coin(&self, issuer: &Address) -> Address {
        self.e.register_stellar_asset_contract_v2(issuer.clone()).address()
    }

    pub fn pool(
        &self,
        boss: &Address,
        feed: &Address,
        coins: &[CoinRule],
        curve: Curve,
        cut: u32,
        open: bool,
    ) -> pool::Client<'a> {
        make_pool(&self.e, &self.blend, boss, &self.team, feed, coins, curve, cut, open)
    }

    /// An open pool by the usual rules, with money in it and loans out of it.
    pub fn busy_pool(&self, boss: &Address, curve: Curve, loans: i128) -> pool::Client<'a> {
        let pool = self.pool(boss, &self.prices.address, &self.coins(), curve, 2_000_000, true);
        lend(&pool, &self.bank, &self.cash, &self.xlm, 1_000_000, loans);
        pool
    }

    /// The boss hands his pool to one with tied hands. He may still open and close it.
    pub fn tie(&self, pool: &pool::Client, owner: &Address) {
        let boss = self.bosses.make(owner, &pool.address, &BytesN::<32>::random(&self.e));
        pool.mock_all_auths().propose_admin(&boss);
        tied_boss::Client::new(&self.e, &boss).take();
        assert_eq!(pool.get_admin(), boss);
    }

    pub fn cash_in(&self, pool: &pool::Client) -> i128 {
        self.cash.balance(&pool.address)
    }

    /// The thief borrows as much as the pool lets him, against `amount` of a coin.
    pub fn grab(&self, pool: &pool::Client, thief: &Address, coin: &Address, amount: i128) -> i128 {
        let (all, had) = (self.cash_in(pool), self.cash.balance(thief));
        let borrow = |part| (BORROW, &self.cash.address, all * part / 1000);
        (1..=1000).rev().any(|part| request(pool, thief, &[(PLEDGE, coin, amount), borrow(part)]));
        self.cash.balance(thief) - had
    }

    /// Everybody else hears of it before us and takes his money out.
    pub fn others_run_first(&self, pool: &pool::Client) {
        let all = self.cash_in(pool);
        let take = |part| (WITHDRAW, &self.cash.address, all * part / 1000);
        assert!((1..=1000).rev().any(|part| request(pool, &self.bank, &[take(part)])));
    }

    /// Shares may neither appear nor disappear, and the dollars at home are really there.
    pub fn assert_books(&self, savers: &[Address], helpers: &[Address]) {
        let books = self.safe.books();
        let of = |who: &Address| self.safe.shares(who) + self.safe.free(who);
        let all: i128 = savers.iter().chain(helpers).map(of).sum();
        assert_eq!(all + opensafe::SEED + books.ripe + books.fresh, books.total);
        assert!(self.cash.balance(&self.safe.address) >= books.loose);
    }
}

/// The reason why the safe said no.
pub fn refusal<T: core::fmt::Debug, X: core::fmt::Debug>(
    answer: Result<Result<T, X>, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>,
) -> Refusal {
    let Err(Ok(error)) = answer else { panic!("expected a refusal: {answer:?}") };
    Refusal::try_from(error).unwrap_or_else(|_| panic!("not one of the safe's reasons: {error:?}"))
}

/// Prints what the last call would cost on the network, and returns the fee.
pub fn cost(e: &Env, what: &str) -> i64 {
    let (used, fee) = (e.cost_estimate().resources(), e.cost_estimate().fee().total);
    let read = used.memory_read_entries + used.disk_read_entries;
    println!(
        "COST {what}: {:.1}M instructions, {} entries read, {} written, {} bytes written, {:.4} XLM",
        used.instructions as f64 / 1e6,
        read,
        used.write_entries,
        used.write_bytes,
        fee as f64 / 1e7
    );
    fee
}

/// Money moved into a busy place, up to the limit of 80%.
pub struct MovedIn<'a> {
    pub w: World<'a>,
    pub p: pool::Client<'a>,
    pub helper: Address,
}

/// A saver has $100,000 in the safe, and a helper has brought it to a new place over eight weeks.
pub fn moved_in<'a>(boss_is_the_trusted_thief: bool) -> MovedIn<'a> {
    let w = if boss_is_the_trusted_thief { world_that_trusts_the_thief() } else { world() };
    w.saver(100_000);
    let boss = if boss_is_the_trusted_thief { w.thief.clone() } else { w.team.clone() };
    let (p, helper) = (w.busy_pool(&boss, REAL, 800_000), w.stranger());
    for _ in 0..8 {
        w.safe.note(&p.address);
        w.days(7);
    }
    w.safe.note(&p.address);
    w.safe.carry(&p.address, &helper);
    MovedIn { w, p, helper }
}

/// Dice that fall the same way every time for the same seed.
pub struct Dice(pub u64);

impl Dice {
    pub fn roll(&mut self, sides: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 >> 11) % sides
    }
}

/// A number from the environment, so that a longer run needs no change here.
pub fn setting(name: &str, otherwise: u64) -> u64 {
    std::env::var(name).ok().and_then(|value| value.parse().ok()).unwrap_or(otherwise)
}

//! Everything the safe writes down, and every reason it has to say no.
use soroban_sdk::{contracterror, contractevent, contracttype, Address, Vec};

/// Parts and yearly rates are written with 7 decimals: 10_000_000 is 100%.
pub const WHOLE: i128 = 10_000_000;
/// Blend keeps its meters (how much one receipt is worth) with 12 decimals.
pub const METER: i128 = 1_000_000_000_000;
pub const YEAR: i128 = 365 * 86_400;
/// The first dollar belongs to the safe for good. Nobody can take it out, so nobody can blow up the
/// price of a share.
pub const SEED: i128 = 10_000_000;
/// Rounding in Blend may cost this much in one move: four ten-millionths of a dollar.
pub const DUST: i128 = 4;

/// A coin that a place may lend against, and the loosest rules it may have for it.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Coin {
    pub asset: Address,
    pub c_factor: u32,
    pub l_factor: u32,
}

/// The numbers of this safe. They are set once, on the first day.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Limits {
    /// Never more than this part of the savings leaves home.
    pub most: i128,
    /// A place may hold this part more for every week it has stood in the window.
    pub step: i128,
    /// Never more than this part of a place is ours.
    pub room: i128,
    /// A move must bring at least this much more a year.
    pub margin: i128,
    /// A place that pays less than this a year is not worth its risk.
    pub floor: i128,
    /// The helper's part of what the savers earn above the old place.
    pub fee: i128,
    /// When a place runs empty, borrowing there must get at least this much dearer a year.
    /// Without that, a borrower could keep the money for ever.
    pub dear: u32,
    /// The most of its money a place may lend out.
    pub full: u32,
    /// The most a place may keep of the interest.
    pub cut: u32,
    /// How long a week is, in seconds: 604_800. The testnet demo uses a minute.
    pub week: u64,
    /// How long a helper's pay stays at risk, in seconds.
    pub pay_lock: u64,
    /// The most the safe takes in on its first day, in dollars. Nobody can repair this code, so a mistake
    /// in it may never have been worth more than this.
    pub roof: i128,
    /// By how much the roof rises every week.
    pub rise: i128,
}

impl Limits {
    /// Something always stays at home, a week is not nothing, and no part is more than the whole.
    pub fn make_sense(&self) -> bool {
        let part = |value: i128| (0..=WHOLE).contains(&value);
        let parts = [self.step, self.room, self.margin, self.floor, self.fee];
        let roof = self.roof >= SEED && self.rise >= 0;
        part(self.most) && self.most < WHOLE && parts.into_iter().all(part) && self.week > 0 && roof
    }
}

/// Whom the safe knows. Always addresses, never code fingerprints: on Stellar a contract can show
/// one fingerprint today and run other code tomorrow (CAP-85), and no contract can see that coming.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Trusted {
    /// Factories whose pools we accept.
    pub makers: Vec<Address>,
    /// Pool bosses that people have looked at: they cannot change a rule.
    pub bosses: Vec<Address>,
    /// Factories that make such bosses.
    pub boss_makers: Vec<Address>,
}

/// `feed` and `coins` are read from the first place, so that place is the yardstick.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Rules {
    pub cash: Address,
    pub trusted: Trusted,
    pub feed: Address,
    pub coins: Vec<Coin>,
    pub limits: Limits,
    /// When the safe was made.
    pub born: u64,
}

/// Where the money is and who is owed what.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Books {
    /// The pool that holds the savings now, if any.
    pub place: Option<Address>,
    /// Dollars at home. The safe counts them itself, so a gift changes nothing.
    pub loose: i128,
    /// All shares: savers, helpers, the first dollar, and pay that is still at risk.
    pub total: i128,
    /// The place's meter when we last looked, and when that was.
    pub meter: i128,
    pub time: u64,
    /// Who brought us here.
    pub helper: Option<Address>,
    /// What the last place really paid a year. A helper earns nothing below it.
    pub base: i128,
    /// At home the base is remembered until then.
    pub base_until: u64,
    /// The helper's shares that are still in the same boat as the savers.
    pub fresh: i128,
    pub ripe: i128,
    /// When `fresh` last turned `ripe`.
    pub turn: u64,
    /// The part of the savings that was away after the last move.
    pub part: i128,
    /// What this place still has to earn back before its helper earns again, in dollars.
    pub short: i128,
}

/// One look at a place's meter.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Reading {
    pub time: u64,
    pub meter: i128,
}

/// A place in the window. `old` starts at time zero, which means "none yet".
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Window {
    pub since: u64,
    pub old: Reading,
    pub new: Reading,
}

/// The only address a saver's money can go to. A change waits a week.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Exit {
    pub to: Address,
    pub next: Option<Address>,
    pub from: u64,
}

#[contracttype]
pub enum Key {
    Rules,
    Books,
    Shares(Address),
    /// A helper's pay that is out of danger and waits to be collected.
    Free(Address),
    Exit(Address),
    Window(Address),
}

/// 1 to 6 are the wrong answers to the six questions, in order.
#[contracterror]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum Refusal {
    UnknownMaker = 1,
    OtherPriceList = 2,
    StrangeCoin = 3,
    LooserRules = 4,
    RulesCanChange = 5,
    ClosedOrUninsured = 6,
    NotAWeekInTheWindow = 10,
    DoesNotPayMore = 11,
    WeWouldBeTooBig = 12,
    MoneyIsMissing = 13,
    AllIsWell = 14,
    NothingToMove = 15,
    TooSmall = 16,
    NotEnoughShares = 17,
    NoCashThereNow = 18,
    SenselessLimits = 19,
    TooMuchForNow = 20,
}

#[contractevent]
pub struct Joined {
    #[topic]
    pub who: Address,
    pub amount: i128,
    pub shares: i128,
}

#[contractevent]
pub struct Left {
    #[topic]
    pub who: Address,
    pub to: Address,
    pub amount: i128,
}

/// The safe has moved money to a place, or more money to the same one.
#[contractevent]
pub struct Carried {
    #[topic]
    pub place: Address,
    #[topic]
    pub helper: Address,
    pub away: i128,
    pub home: i128,
}

/// We were too big for a place, and some of the money came home.
#[contractevent]
pub struct Trimmed {
    #[topic]
    pub place: Address,
    pub away: i128,
    pub home: i128,
}

/// Somebody rang the bell, and it was true.
#[contractevent]
pub struct Rang {
    #[topic]
    pub place: Address,
    #[topic]
    pub who: Address,
    /// The question that went wrong, or 0 if the place only stopped paying.
    pub why: u32,
    pub away: i128,
    pub home: i128,
}

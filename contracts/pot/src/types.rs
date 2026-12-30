//! Everything the pots write down, and every reason they have to say no.
use soroban_sdk::{contracterror, contractevent, contracttype, Address, BytesN, String, Vec};

/// Set once, on the first day. Only `pots`, the number of pots so far, ever changes.
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Setup {
    pub safe: Address,
    pub cash: Address,
    pub pots: u32,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Member {
    pub who: Address,
    /// The name that the others see. It is public.
    pub nick: String,
    /// His part of the pot, in shares of the safe.
    pub shares: i128,
    /// Has he said yes to the bill that is open now?
    pub yes: bool,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Bill {
    pub number: u32,
    /// Who asked.
    pub who: Address,
    /// Who gets the money.
    pub to: Address,
    pub amount: i128,
    pub what: String,
    /// When it was paid, or 0.
    pub time: u64,
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Pot {
    pub name: String,
    /// Whoever has the key that belongs to this may come in. The key is in the link.
    pub door: BytesN<32>,
    /// A locked pot lets nobody in, with or without the key.
    pub locked: bool,
    pub members: Vec<Member>,
    /// The bill that is open now, or nothing. Never more than one.
    pub bill: Vec<Bill>,
    /// How many bills there were.
    pub bills: u32,
    /// The last few that were paid, the newest at the end.
    pub paid: Vec<Bill>,
}

#[contracttype]
pub enum Key {
    Setup,
    Pot(u32),
}

#[contracterror]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u32)]
pub enum No {
    NoSuchPot = 101,
    NotInThisPot = 102,
    AlreadyIn = 103,
    NameIsTaken = 104,
    BadName = 105,
    PotIsFull = 106,
    TooSmall = 107,
    /// More than your own part.
    NotYours = 108,
    /// There is no such bill, or it has changed since you looked.
    NoSuchBill = 109,
    /// The bill is more than what is in the pot.
    NotEnough = 110,
    Locked = 111,
}

#[contractevent]
pub struct Put {
    #[topic]
    pub pot: u32,
    #[topic]
    pub who: Address,
    pub amount: i128,
}

/// Somebody in the pot has locked it, or opened it again.
#[contractevent]
pub struct Door {
    #[topic]
    pub pot: u32,
    #[topic]
    pub who: Address,
    pub locked: bool,
}

#[contractevent]
pub struct Took {
    #[topic]
    pub pot: u32,
    #[topic]
    pub who: Address,
    pub amount: i128,
}

#[contractevent]
pub struct Paid {
    #[topic]
    pub pot: u32,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

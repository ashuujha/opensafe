#![no_std]
//! Pots that friends fill together, and that nobody can run away with.
//!
//! One person makes a pot and sends a link. The others put money in, and it waits in OpenSafe, where it earns, and
//! where it comes home by itself if its pool closes. Two things can happen to it, and no third:
//!
//! - somebody takes out his own part, whenever he likes;
//! - the group pays a bill, once everybody who has money in the pot has said yes to exactly that bill.
//!
//! Only somebody with the link comes in, and once the pot is locked, nobody does.
//!
//! The person who made the pot can do nothing that the others cannot. This contract has no owner and no way to change
//! its code. To OpenSafe it is one saver like any other, so that contract did not have to change either.
mod types;

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contractimpl, panic_with_error, token, vec,
    xdr::ToXdr,
    Address, BytesN, Env, IntoVal, String, Symbol, Vec,
};
pub use types::{Bill, Door, Key, Member, No, Paid, Pot, Put, Setup, Took};

/// So many people fit into one pot.
pub const MOST: u32 = 12;
/// The longest name of a pot or a bill, and of a person, in bytes.
pub const LONG: u32 = 60;
pub const NICK: u32 = 30;
/// So many paid bills are remembered.
pub const MEMORY: u32 = 5;

// Stellar puts entries to sleep that nobody pays rent for. Whoever touches one keeps it awake.
const ALL_AWAKE: (u32, u32) = (50_000, 500_000);
const POT_AWAKE: (u32, u32) = (500_000, 2_000_000);

/// The four things that we ask of OpenSafe.
#[contractclient(name = "SafeClient")]
pub trait Safe {
    fn join(e: Env, who: Address, amount: i128, exit: Address) -> i128;
    fn leave(e: Env, who: Address, shares: i128) -> i128;
    fn shares(e: Env, who: Address) -> i128;
    fn claim(e: Env, who: Address) -> i128;
}

#[contract]
pub struct Pots;

#[contractimpl]
impl Pots {
    pub fn __constructor(e: Env, safe: Address, cash: Address) {
        e.storage().instance().set(&Key::Setup, &Setup { safe, cash, pots: 0 });
    }

    // ------------------------------------------------------------------------------------ in

    /// Make a pot, with the first money in it. `door` is a public key, and the key that belongs to it is in the link
    /// that you send to your friends. Returns the number of the pot.
    pub fn make(
        e: Env,
        who: Address,
        nick: String,
        name: String,
        door: BytesN<32>,
        amount: i128,
    ) -> u32 {
        who.require_auth();
        short(&e, &name, LONG);
        let mut setup = setup(&e);
        setup.pots += 1;
        e.storage().instance().set(&Key::Setup, &setup);
        e.storage().instance().extend_ttl(ALL_AWAKE.0, ALL_AWAKE.1);
        let mut pot = Pot {
            name,
            door,
            locked: false,
            members: vec![&e],
            bill: vec![&e],
            bills: 0,
            paid: vec![&e],
        };
        add(&e, &mut pot, &who, nick);
        fill(&e, &setup, setup.pots, &mut pot, &who, amount);
        setup.pots
    }

    /// Come in with your first money. `pass` is made with the key in the link, for this pot and for you alone. So
    /// nobody can use it again, although everybody can read it in the ledger.
    pub fn enter(e: Env, id: u32, who: Address, nick: String, amount: i128, pass: BytesN<64>) {
        who.require_auth();
        let mut pot = pot(&e, id);
        if pot.locked {
            panic_with_error!(&e, No::Locked);
        }
        let words = (e.current_contract_address(), id, who.clone()).to_xdr(&e);
        e.crypto().ed25519_verify(&pot.door, &words, &pass);
        if seat(&pot, &who).is_some() {
            panic_with_error!(&e, No::AlreadyIn);
        }
        add(&e, &mut pot, &who, nick);
        fill(&e, &setup(&e), id, &mut pot, &who, amount);
    }

    /// Lock the pot when all your friends are in it, or open it again. Everybody in it may do that. The money does not
    /// move, and a bill that is open stays open.
    pub fn lock(e: Env, id: u32, who: Address, locked: bool) {
        who.require_auth();
        let mut pot = pot(&e, id);
        member(&e, &pot, &who);
        pot.locked = locked;
        keep(&e, id, &pot);
        Door { pot: id, who, locked }.publish(&e);
    }

    /// Put more in.
    pub fn put(e: Env, id: u32, who: Address, amount: i128) {
        who.require_auth();
        let mut pot = pot(&e, id);
        member(&e, &pot, &who);
        fill(&e, &setup(&e), id, &mut pot, &who, amount);
    }

    // ----------------------------------------------------------------------------------- out

    /// Take your own money back: so many of your shares. You need nobody for that. Returns the dollars.
    pub fn take(e: Env, id: u32, who: Address, shares: i128) -> i128 {
        who.require_auth();
        let (setup, mut pot) = (setup(&e), pot(&e, id));
        let (at, mut me) = member(&e, &pot, &who);
        if shares <= 0 || shares > me.shares {
            panic_with_error!(&e, No::NotYours);
        }
        me.shares -= shares;
        pot.members.set(at, me);
        changed(&e, &mut pot);
        keep(&e, id, &pot);
        let here = e.current_contract_address();
        let amount = SafeClient::new(&e, &setup.safe).leave(&here, &shares);
        token::Client::new(&e, &setup.cash).transfer(&here, &who, &amount);
        Took { pot: id, who, amount }.publish(&e);
        amount
    }

    /// Ask the others to pay a bill out of the pot. It takes the place of an older bill, and nobody has said yes to
    /// it yet, except you. Returns true if that was already enough, because you are alone.
    pub fn ask(e: Env, id: u32, who: Address, to: Address, amount: i128, what: String) -> bool {
        who.require_auth();
        let mut pot = pot(&e, id);
        member(&e, &pot, &who);
        short(&e, &what, LONG);
        if amount <= 0 {
            panic_with_error!(&e, No::TooSmall);
        }
        changed(&e, &mut pot);
        pot.bills += 1;
        pot.bill =
            vec![&e, Bill { number: pot.bills, who: who.clone(), to, amount, what, time: 0 }];
        say_yes(&e, id, pot, &who)
    }

    /// Say yes to the bill with this number. The last yes pays it. Everybody gives the same part of what he has.
    /// Returns true if it is paid.
    pub fn yes(e: Env, id: u32, who: Address, number: u32) -> bool {
        who.require_auth();
        let pot = pot(&e, id);
        member(&e, &pot, &who);
        is_open(&e, &pot, number);
        say_yes(&e, id, pot, &who)
    }

    /// Say no. The bill is gone.
    pub fn no(e: Env, id: u32, who: Address, number: u32) {
        who.require_auth();
        let mut pot = pot(&e, id);
        member(&e, &pot, &who);
        is_open(&e, &pot, number);
        changed(&e, &mut pot);
        keep(&e, id, &pot);
    }

    // ---------------------------------------------------------------------------------- look

    pub fn setup(e: Env) -> Setup {
        setup(&e)
    }

    pub fn pot(e: Env, id: u32) -> Pot {
        pot(&e, id)
    }

    /// What a pot is worth today, in dollars with 7 decimals.
    pub fn worth(e: Env, id: u32) -> i128 {
        let shares = all(&pot(&e, id));
        if shares == 0 {
            return 0;
        }
        let (here, setup) = (e.current_contract_address(), setup(&e));
        let safe = SafeClient::new(&e, &setup.safe);
        shares * safe.claim(&here) / safe.shares(&here)
    }
}

fn setup(e: &Env) -> Setup {
    e.storage().instance().get(&Key::Setup).unwrap()
}

fn pot(e: &Env, id: u32) -> Pot {
    match e.storage().persistent().get(&Key::Pot(id)) {
        Some(pot) => pot,
        None => panic_with_error!(e, No::NoSuchPot),
    }
}

/// Writes a pot down and keeps it awake. Who has nothing left in it is no longer in it.
fn keep(e: &Env, id: u32, pot: &Pot) {
    let mut pot = pot.clone();
    while let Some(at) = pot.members.iter().position(|member| member.shares == 0) {
        pot.members.remove(at as u32);
    }
    e.storage().persistent().set(&Key::Pot(id), &pot);
    e.storage().persistent().extend_ttl(&Key::Pot(id), POT_AWAKE.0, POT_AWAKE.1);
}

fn all(pot: &Pot) -> i128 {
    pot.members.iter().map(|member| member.shares).sum()
}

fn seat(pot: &Pot, who: &Address) -> Option<u32> {
    pot.members.iter().position(|member| member.who == *who).map(|at| at as u32)
}

fn member(e: &Env, pot: &Pot, who: &Address) -> (u32, Member) {
    match seat(pot, who) {
        Some(at) => (at, pot.members.get_unchecked(at)),
        None => panic_with_error!(e, No::NotInThisPot),
    }
}

fn is_open(e: &Env, pot: &Pot, number: u32) {
    if pot.bill.first().map(|bill| bill.number) != Some(number) {
        panic_with_error!(e, No::NoSuchBill);
    }
}

fn short(e: &Env, text: &String, most: u32) {
    if text.is_empty() || text.len() > most {
        panic_with_error!(e, No::BadName);
    }
}

/// A new person. Two people in one pot cannot have the same name, so nobody can look like somebody else.
fn add(e: &Env, pot: &mut Pot, who: &Address, nick: String) {
    short(e, &nick, NICK);
    if pot.members.iter().any(|member| member.nick == nick) {
        panic_with_error!(e, No::NameIsTaken);
    }
    if pot.members.len() >= MOST {
        panic_with_error!(e, No::PotIsFull);
    }
    pot.members.push_back(Member { who: who.clone(), nick, shares: 0, yes: false });
}

/// People have said yes to a bill for this group with this money. If either changes, they have to be asked again.
fn changed(e: &Env, pot: &mut Pot) {
    let mut members: Vec<Member> = vec![e];
    for member in pot.members.iter() {
        members.push_back(Member { yes: false, ..member });
    }
    (pot.members, pot.bill) = (members, vec![e]);
}

/// Dollars go from a person to the safe. The shares are his, and written down here.
fn fill(e: &Env, setup: &Setup, id: u32, pot: &mut Pot, who: &Address, amount: i128) {
    if amount <= 0 {
        panic_with_error!(e, No::TooSmall);
    }
    let here = e.current_contract_address();
    token::Client::new(e, &setup.cash).transfer(who, &here, &amount);
    // The safe fetches the dollars from us. This allows exactly that one payment.
    let args = (here.clone(), setup.safe.clone(), amount).into_val(e);
    let context =
        ContractContext { contract: setup.cash.clone(), fn_name: Symbol::new(e, "transfer"), args };
    e.authorize_as_current_contract(vec![
        e,
        InvokerContractAuthEntry::Contract(SubContractInvocation {
            context,
            sub_invocations: vec![e],
        }),
    ]);
    let shares = SafeClient::new(e, &setup.safe).join(&here, &amount, &here);
    changed(e, pot);
    let (at, mut me) = member(e, pot, who);
    me.shares += shares;
    pot.members.set(at, me);
    keep(e, id, pot);
    Put { pot: id, who: who.clone(), amount }.publish(e);
}

fn say_yes(e: &Env, id: u32, mut pot: Pot, who: &Address) -> bool {
    let (at, mut me) = member(e, &pot, who);
    me.yes = true;
    pot.members.set(at, me);
    let paid = pot.members.iter().all(|member| member.yes);
    if paid {
        pay(e, id, &mut pot);
    }
    keep(e, id, &pot);
    paid
}

/// Everybody has said yes. The bill gets exactly its amount, and everybody gives the same part of his shares.
fn pay(e: &Env, id: u32, pot: &mut Pot) {
    let bill = pot.bill.get_unchecked(0);
    let (here, setup) = (e.current_contract_address(), setup(e));
    let safe = SafeClient::new(e, &setup.safe);
    let (ours, claim, all) = (safe.shares(&here), safe.claim(&here), all(pot));
    // Rounded up here and below, so that the shares written down are never more than the shares we have.
    let up = |a: i128, b: i128, c: i128| (a * b + c - 1) / c;
    if bill.amount > claim {
        panic_with_error!(e, No::NotEnough);
    }
    let needs = up(bill.amount, ours, claim);
    if needs > all {
        panic_with_error!(e, No::NotEnough);
    }
    changed(e, pot);
    for (at, member) in pot.members.iter().enumerate() {
        let shares = member.shares - up(member.shares, needs, all);
        pot.members.set(at as u32, Member { shares, ..member });
    }
    if pot.paid.len() == MEMORY {
        pot.paid.pop_front();
    }
    pot.paid.push_back(Bill { time: e.ledger().timestamp(), ..bill.clone() });
    let got = safe.leave(&here, &needs);
    if got < bill.amount {
        panic_with_error!(e, No::NotEnough);
    }
    token::Client::new(e, &setup.cash).transfer(&here, &bill.to, &bill.amount);
    Paid { pot: id, to: bill.to, amount: bill.amount }.publish(e);
}

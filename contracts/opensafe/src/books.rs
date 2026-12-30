//! Shares, pay and exits: who is owed what.
use crate::money;
use crate::types::{Books, Exit, Key, Refusal, Rules, METER, WHOLE, YEAR};
use soroban_sdk::{panic_with_error, Address, Env, IntoVal, Val};

// Stellar puts entries to sleep that nobody pays rent for. Whoever touches one keeps it awake
// (counted in ledgers of about five seconds).
const SAFE_AWAKE: (u32, u32) = (50_000, 500_000);
const ENTRY_AWAKE: (u32, u32) = (500_000, 2_000_000);

/// Every call starts here. It works out what the place has earned since the last time, and the
/// helper's part of it. It writes nothing, so looking at the safe costs nobody anything.
pub fn open(e: &Env) -> (Rules, Books) {
    let rules: Rules = e.storage().instance().get(&Key::Rules).unwrap();
    let mut books: Books = e.storage().instance().get(&Key::Books).unwrap();
    let now = e.ledger().timestamp();
    if books.place.is_some() {
        let (receipts, meter) = money::receipts(e, &rules, &books);
        if meter < books.meter {
            // The place lost money. The helper's open pay goes first, and he earns nothing more here.
            books.total -= books.ripe + books.fresh;
            (books.ripe, books.fresh, books.helper) = (0, 0, None);
        } else if books.helper.is_some() && now > books.time {
            let was = receipts * books.meter / METER;
            let grown = receipts * meter / METER - was;
            let anyway = was * books.base * (now - books.time) as i128 / WHOLE / YEAR;
            let gain = grown - anyway - books.short;
            let all = books.loose + was + grown;
            if gain >= 0 {
                let pay = gain * rules.limits.fee / WHOLE;
                let shares = pay * books.total / (all - pay);
                books.total += shares;
                books.fresh += shares;
                books.short = 0;
            } else {
                books.short = make_up(&mut books, rules.limits.fee, -gain, all);
            }
        }
        books.meter = meter;
    }
    books.time = now;
    (rules, books)
}

/// The place has paid less than the last one would have. The helper loses his part of that from the
/// pay that is still at risk. Returns what the place has to earn back before he earns again.
fn make_up(books: &mut Books, fee: i128, loss: i128, all: i128) -> i128 {
    let at_risk = (books.ripe + books.fresh) * all / books.total;
    let back = (loss * fee / WHOLE).min(at_risk);
    if back == 0 {
        return loss;
    }
    let shares = back * books.total / all;
    let from_fresh = shares.min(books.fresh);
    books.fresh -= from_fresh;
    books.ripe -= shares - from_fresh;
    books.total -= shares;
    loss - back * WHOLE / fee
}

/// Every call that changes something ends here.
pub fn close(e: &Env, books: &Books) {
    e.storage().instance().set(&Key::Books, books);
    e.storage().instance().extend_ttl(SAFE_AWAKE.0, SAFE_AWAKE.1);
}

/// Our last receipt is gone. The helper brought us here and we left whole, so his pay is free.
pub fn leave_place(e: &Env, rules: &Rules, books: &mut Books) {
    if let Some(helper) = books.helper.take() {
        set_free(e, &helper, books.ripe + books.fresh);
    }
    (books.ripe, books.fresh, books.place) = (0, 0, None);
    books.base_until = e.ledger().timestamp() + rules.limits.pay_lock;
}

/// The most the safe may be worth when somebody puts money in. It rises every week.
pub fn roof(e: &Env, rules: &Rules) -> i128 {
    let weeks = (e.ledger().timestamp() - rules.born) / rules.limits.week;
    rules.limits.roof + rules.limits.rise * weeks as i128
}

/// Turns arrived dollars into shares. `all` is what the safe was worth before they came.
pub fn let_in(
    e: &Env,
    rules: &Rules,
    books: &mut Books,
    all: i128,
    who: &Address,
    amount: i128,
    exit: &Address,
) -> i128 {
    if amount <= 0 || all <= 0 {
        panic_with_error!(e, Refusal::TooSmall);
    }
    if all + amount > roof(e, rules) {
        panic_with_error!(e, Refusal::TooMuchForNow);
    }
    let shares = amount * books.total / all;
    // Rounding may never cost a saver more than a millionth of what he brings.
    if shares * all / books.total < amount - amount / 1_000_000 - 1 {
        panic_with_error!(e, Refusal::TooSmall);
    }
    let key = Key::Exit(who.clone());
    if !e.storage().persistent().has(&key) {
        keep(e, &key, &Exit { to: exit.clone(), next: None, from: 0 });
    }
    books.loose += amount;
    books.total += shares;
    give(e, who, shares);
    shares
}

pub fn shares_of(e: &Env, who: &Address) -> i128 {
    e.storage().persistent().get(&Key::Shares(who.clone())).unwrap_or(0)
}

pub fn give(e: &Env, who: &Address, more: i128) {
    let key = Key::Shares(who.clone());
    match shares_of(e, who) + more {
        0 => e.storage().persistent().remove(&key),
        shares => keep(e, &key, &shares),
    }
}

pub fn free_of(e: &Env, helper: &Address) -> i128 {
    e.storage().persistent().get(&Key::Free(helper.clone())).unwrap_or(0)
}

pub fn set_free(e: &Env, helper: &Address, more: i128) {
    if more > 0 {
        keep(e, &Key::Free(helper.clone()), &(free_of(e, helper) + more));
    }
}

/// Where this saver's money goes when it leaves.
pub fn exit_of(e: &Env, who: &Address) -> Address {
    let exit: Option<Exit> = e.storage().persistent().get(&Key::Exit(who.clone()));
    match exit {
        None => who.clone(),
        Some(Exit { next: Some(next), from, .. }) if e.ledger().timestamp() >= from => next,
        Some(exit) => exit.to,
    }
}

/// Writes an entry and keeps it awake.
pub fn keep<T: IntoVal<Env, Val>>(e: &Env, key: &Key, value: &T) {
    e.storage().persistent().set(key, value);
    e.storage().persistent().extend_ttl(key, ENTRY_AWAKE.0, ENTRY_AWAKE.1);
}

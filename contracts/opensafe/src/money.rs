//! Reading meters and moving money. Nothing outside this file moves a dollar in or out of a place.
use crate::books;
use crate::questions::pool;
use crate::types::{Books, Key, Refusal, Rules, Window, METER, WHOLE, YEAR};
use soroban_sdk::auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation};
use soroban_sdk::{panic_with_error, token, vec, Address, Env, IntoVal, Symbol};

// Blend's names for what we want from a pool.
const SUPPLY: u32 = 0;
pub const WITHDRAW: u32 = 1;
pub const WITHDRAW_COLLATERAL: u32 = 3;

/// A reading is too old to compare after this many weeks.
const STALE_WEEKS: u64 = 5;

pub fn meter(e: &Env, rules: &Rules, place: &Address) -> i128 {
    pool::Client::new(e, place).get_reserve(&rules.cash).data.b_rate
}

/// What a place really paid savers a year, from its own meter, over at least a week. A price that is
/// only pumped up for a moment does not show. `None` if there is no reading to compare with.
pub fn rate(e: &Env, rules: &Rules, place: &Address) -> Option<i128> {
    let (now, week) = (e.ledger().timestamp(), rules.limits.week);
    let window: Window = e.storage().persistent().get(&Key::Window(place.clone()))?;
    let from = if now >= window.new.time + week { window.new } else { window.old };
    if now > from.time + STALE_WEEKS * week {
        return None;
    }
    let grown = meter(e, rules, place) - from.meter;
    Some(grown * WHOLE * YEAR / from.meter / (now - from.time) as i128)
}

/// The same for those who cannot go on without it.
pub fn paid(e: &Env, rules: &Rules, place: &Address) -> i128 {
    rate(e, rules, place).unwrap_or_else(|| panic_with_error!(e, Refusal::NotAWeekInTheWindow))
}

/// Our receipts at the place, and what one is worth.
pub fn receipts(e: &Env, rules: &Rules, books: &Books) -> (i128, i128) {
    let Some(place) = &books.place else {
        return (0, 0);
    };
    let pool = pool::Client::new(e, place);
    let cash = pool.get_reserve(&rules.cash);
    let ours = pool.get_positions(&e.current_contract_address()).supply;
    (ours.get(cash.config.index).unwrap_or(0), cash.data.b_rate)
}

/// Everything there is: the dollars at home and the dollars away.
pub fn worth(e: &Env, rules: &Rules, books: &Books) -> i128 {
    let (receipts, meter) = receipts(e, rules, books);
    books.loose + receipts * meter / METER
}

/// What other people have in a place, next to `away` of ours.
pub fn others(e: &Env, rules: &Rules, place: &Address, away: i128) -> i128 {
    let data = pool::Client::new(e, place).get_reserve(&rules.cash).data;
    data.b_supply * data.b_rate / METER - away
}

pub fn put_in(e: &Env, rules: &Rules, books: &mut Books, place: &Address, amount: i128) {
    let me = e.current_contract_address();
    // The pool will fetch exactly this sum. The permission covers one transfer inside the next call,
    // and nothing is left of it afterwards.
    let fetch = SubContractInvocation {
        context: ContractContext {
            contract: rules.cash.clone(),
            fn_name: Symbol::new(e, "transfer"),
            args: (me.clone(), place.clone(), amount).into_val(e),
        },
        sub_invocations: vec![e],
    };
    e.authorize_as_current_contract(vec![e, InvokerContractAuthEntry::Contract(fetch)]);
    pool::Client::new(e, place).submit(&me, &me, &me, &vec![e, wish(rules, SUPPLY, amount)]);
    books.loose -= amount;
    books.place = Some(place.clone());
    books.meter = meter(e, rules, place);
}

/// Takes out what is asked, or as much as the place can give right now. The rest can follow later.
pub fn take_out(e: &Env, rules: &Rules, books: &mut Books, amount: i128) {
    let Some(place) = books.place.clone() else {
        return;
    };
    let me = e.current_contract_address();
    let cash = token::Client::new(e, &rules.cash);
    let pool = pool::Client::new(e, &place);
    let data = pool.get_reserve(&rules.cash).data;
    let owed = data.d_supply * data.d_rate / METER;
    // Blend refuses to be lent out to the very last coin, so leave a millionth.
    let free = data.b_supply * data.b_rate / METER - owed - owed / 1_000_000 - 10;
    let amount = if owed > 0 { amount.min(free) } else { amount };
    if amount <= 0 {
        return;
    }
    let before = cash.balance(&me);
    pool.submit(&me, &me, &me, &vec![e, wish(rules, WITHDRAW, amount)]);
    books.loose += cash.balance(&me) - before;
    if receipts(e, rules, books).0 == 0 {
        books::leave_place(e, rules, books);
    }
}

pub fn wish(rules: &Rules, request_type: u32, amount: i128) -> pool::Request {
    pool::Request { request_type, address: rules.cash.clone(), amount }
}

#![no_std]
//! # OpenSafe
//!
//! One savings safe for many people, on top of Blend's lending pools.
//!
//! **Anyone may point at a better place, and nobody but the safe touches the money.**
//!
//! 1. A new place waits a week in the window, and the safe asks it six questions itself. After that
//!    it gets a little more money every week, and never all of it.
//! 2. The same questions hold on every day after. If an answer goes wrong, anyone may ring the bell,
//!    and the money comes home.
//! 3. After every move the money is counted. If some is missing, everything is undone.
//! 4. Whoever brought us to a place is paid from what we really earned there, and his latest pay
//!    stays in the same boat as the savings.
//! 5. Nobody has a master key, and there is no upgrade. Whom the safe trusts is fixed on the first
//!    day. A new maker means a new safe, and people walk over themselves.
//!
//! Testnet only. Nobody outside the team has checked this code.
mod books;
mod money;
mod questions;
mod types;

pub use questions::{factory, pool};
pub use types::*;

use soroban_sdk::{contract, contractimpl, panic_with_error, token, vec, Address, Env, Vec};

/// "Far above" our part of a place is this many tenths of it: 40% when the limit is a quarter.
const FAR: i128 = 16;

#[contract]
pub struct OpenSafe;

#[contractimpl]
impl OpenSafe {
    /// `first` is the yardstick: its price list, its coins and its lending rules become the loosest
    /// this safe will ever accept. The creator gives the first dollar away and has no power later.
    pub fn __constructor(
        e: Env,
        creator: Address,
        first: Address,
        cash: Address,
        trusted: Trusted,
        limits: Limits,
    ) {
        if !limits.make_sense() {
            panic_with_error!(&e, Refusal::SenselessLimits);
        }
        let pool = pool::Client::new(&e, &first);
        let mut coins: Vec<Coin> = vec![&e];
        for asset in pool.get_reserve_list().iter() {
            let config = pool.get_reserve(&asset).config;
            coins.push_back(Coin { asset, c_factor: config.c_factor, l_factor: config.l_factor });
        }
        let born = e.ledger().timestamp();
        let rules = Rules { cash, trusted, feed: pool.get_config().oracle, coins, limits, born };
        if !questions::known_maker(&e, &rules, &first) {
            panic_with_error!(&e, Refusal::UnknownMaker);
        }
        if questions::listed(&e, &rules.feed).is_none() {
            panic_with_error!(&e, Refusal::OtherPriceList);
        }
        creator.require_auth();
        token::Client::new(&e, &rules.cash).transfer(&creator, e.current_contract_address(), &SEED);
        e.storage().instance().set(&Key::Rules, &rules);
        let now = e.ledger().timestamp();
        books::close(
            &e,
            &Books {
                place: None,
                loose: SEED,
                total: SEED,
                meter: 0,
                time: now,
                helper: None,
                base: 0,
                base_until: 0,
                fresh: 0,
                ripe: 0,
                turn: now,
                part: 0,
                short: 0,
            },
        );
    }

    // ---------------------------------------------------------------------------------- savers

    /// Put dollars in. `exit` counts the first time only: the one address this saver's money can
    /// ever go to. Returns the shares.
    pub fn join(e: Env, who: Address, amount: i128, exit: Address) -> i128 {
        who.require_auth();
        let (rules, mut books) = books::open(&e);
        let all = money::worth(&e, &rules, &books);
        let shares = books::let_in(&e, &rules, &mut books, all, &who, amount, &exit);
        token::Client::new(&e, &rules.cash).transfer(&who, e.current_contract_address(), &amount);
        books::close(&e, &books);
        Joined { who, amount, shares }.publish(&e);
        shares
    }

    /// One signature takes a saver's dollars out of an old Blend pool and straight in here. It works
    /// for a closed pool too. Only what really arrives is counted.
    pub fn move_in(e: Env, who: Address, from: Address, exit: Address) -> i128 {
        who.require_auth();
        let (rules, mut books) = books::open(&e);
        let all = money::worth(&e, &rules, &books);
        let me = e.current_contract_address();
        let cash = token::Client::new(&e, &rules.cash);
        let old = pool::Client::new(&e, &from);
        let index = old.get_reserve(&rules.cash).config.index;
        let has = old.get_positions(&who);
        let mut wishes = vec![&e];
        if has.supply.get(index).unwrap_or(0) > 0 {
            wishes.push_back(money::wish(&rules, money::WITHDRAW, i64::MAX as i128));
        }
        if has.collateral.get(index).unwrap_or(0) > 0 {
            wishes.push_back(money::wish(&rules, money::WITHDRAW_COLLATERAL, i64::MAX as i128));
        }
        let before = cash.balance(&me);
        old.submit(&who, &who, &me, &wishes);
        let amount = cash.balance(&me) - before;
        let shares = books::let_in(&e, &rules, &mut books, all, &who, amount, &exit);
        books::close(&e, &books);
        Joined { who, amount, shares }.publish(&e);
        shares
    }

    /// Take money out. It goes to the saver's exit address, whoever asks. Home and place each pay
    /// their part, and what came in after the last move is paid from home: somebody who puts money
    /// in and takes it out again does not call home the savings of others. Returns the dollars.
    pub fn leave(e: Env, who: Address, shares: i128) -> i128 {
        who.require_auth();
        let (rules, mut books) = books::open(&e);
        if shares <= 0 || shares > books::shares_of(&e, &who) {
            panic_with_error!(&e, Refusal::NotEnoughShares);
        }
        let all = money::worth(&e, &rules, &books);
        let amount = shares * all / books.total;
        // What home would keep if as much stayed away as after the last move. Never "home pays
        // first": that would send the first savers' whole money away in the first week.
        let keeps = (all - amount) * (WHOLE - books.part) / WHOLE;
        let from_home = (amount * books.loose / all).max(books.loose - keeps).min(amount);
        let from_place = amount - from_home;
        if from_place > 0 {
            let before = books.loose;
            money::take_out(&e, &rules, &mut books, from_place + 1);
            if books.loose - before < from_place {
                panic_with_error!(&e, Refusal::NoCashThereNow);
            }
        }
        books.loose -= amount;
        books.total -= shares;
        books::give(&e, &who, -shares);
        let to = books::exit_of(&e, &who);
        token::Client::new(&e, &rules.cash).transfer(&e.current_contract_address(), &to, &amount);
        books::close(&e, &books);
        Left { who, to, amount }.publish(&e);
        amount
    }

    /// Ask for another exit address. The change waits a week.
    pub fn set_exit(e: Env, who: Address, to: Address) {
        who.require_auth();
        let (rules, _) = books::open(&e);
        let from = e.ledger().timestamp() + rules.limits.week;
        let exit = Exit { to: books::exit_of(&e, &who), next: Some(to), from };
        books::keep(&e, &Key::Exit(who), &exit);
    }

    /// The present exit address stops a waiting change. That is the way out if a key was stolen.
    pub fn stop_exit(e: Env, who: Address) {
        let to = books::exit_of(&e, &who);
        to.require_auth();
        books::keep(&e, &Key::Exit(who), &Exit { to, next: None, from: 0 });
    }

    // ------------------------------------------------------------------------------- strangers

    /// Read a place's meter. The first reading puts the place in the window.
    pub fn note(e: Env, place: Address) {
        let (rules, _) = books::open(&e);
        if !questions::known_maker(&e, &rules, &place) {
            panic_with_error!(&e, Refusal::UnknownMaker);
        }
        let now = e.ledger().timestamp();
        let new = Reading { time: now, meter: money::meter(&e, &rules, &place) };
        let key = Key::Window(place);
        let window = match e.storage().persistent().get::<_, Window>(&key) {
            None => Window { since: now, old: Reading { time: 0, meter: 0 }, new },
            Some(seen) if now >= seen.new.time + rules.limits.week => {
                Window { since: seen.since, old: seen.new, new }
            }
            Some(seen) => seen,
        };
        books::keep(&e, &key, &window);
    }

    /// "There is a better place." Or: "this place may hold more by now." The safe checks it, moves
    /// the money itself and counts it. Whoever calls this signs nothing and holds nothing.
    pub fn carry(e: Env, to: Address, helper: Address) {
        let (rules, mut books) = books::open(&e);
        if let Some(refusal) = questions::ask(&e, &rules, &to, None) {
            panic_with_error!(&e, refusal);
        }
        let limits = &rules.limits;
        let now = e.ledger().timestamp();
        let there = money::paid(&e, &rules, &to);
        let all = money::worth(&e, &rules, &books);
        let away = all - books.loose;
        let staying = books.place == Some(to.clone());

        // How much may go: a little more for every week in the window, and never everything.
        let window: Window = e.storage().persistent().get(&Key::Window(to.clone())).unwrap();
        let weeks = ((now - window.since) / limits.week) as i128;
        let goal = all * limits.most.min(limits.step * weeks) / WHOLE;
        if goal <= 0 {
            panic_with_error!(&e, Refusal::NothingToMove);
        }
        let others = money::others(&e, &rules, &to, if staying { away } else { 0 });
        if goal * WHOLE > (others + goal) * limits.room {
            panic_with_error!(&e, Refusal::WeWouldBeTooBig);
        }

        if !staying {
            // Our own money waters the rate down, so count with less than the place pays today.
            let part = others * WHOLE / (others + goal);
            let there = there * part / WHOLE * part / WHOLE;
            let remembered = if now < books.base_until { books.base } else { 0 };
            let (base, bar) = match &books.place {
                Some(place) => {
                    let here = money::paid(&e, &rules, place);
                    (here, (here + limits.margin) * away)
                }
                None => (remembered, limits.floor * goal),
            };
            if there * goal < bar {
                panic_with_error!(&e, Refusal::DoesNotPayMore);
            }
            money::take_out(&e, &rules, &mut books, away + 1);
            if books.place.is_some() {
                panic_with_error!(&e, Refusal::NoCashThereNow);
            }
            (books.helper, books.base, books.turn) = (Some(helper.clone()), base, now);
            books.short = 0; // what another place lost is not this helper's fault
        }
        let more = goal - (money::worth(&e, &rules, &books) - books.loose);
        if more > 0 {
            money::put_in(&e, &rules, &mut books, &to, more);
        }
        let away = Self::count(&e, &rules, &mut books, all);
        books::close(&e, &books);
        Carried { place: to, helper, away, home: books.loose }.publish(&e);
    }

    /// "We have become too big for this place." That happens when others leave it, or when somebody made
    /// it look bigger while the money moved. If we are far above our part, what is too much comes home.
    /// Not at the first dollar above it, or a big lender could send the savings home by stepping out
    /// for a moment. Returns what stays there.
    pub fn trim(e: Env) -> i128 {
        let (rules, mut books) = books::open(&e);
        let Some(place) = books.place.clone() else {
            panic_with_error!(&e, Refusal::NothingToMove);
        };
        let room = rules.limits.room;
        let all = money::worth(&e, &rules, &books);
        let (away, loose) = (all - books.loose, books.loose);
        let others = money::others(&e, &rules, &place, away);
        if away * WHOLE <= (others + away) * (room * FAR / 10) {
            panic_with_error!(&e, Refusal::AllIsWell);
        }
        money::take_out(&e, &rules, &mut books, away - others * room / (WHOLE - room));
        if books.loose == loose {
            panic_with_error!(&e, Refusal::NoCashThereNow);
        }
        let away = Self::count(&e, &rules, &mut books, all);
        books::close(&e, &books);
        Trimmed { place, away, home: books.loose }.publish(&e);
        away
    }

    /// Ring the bell: "something is wrong with this place." The safe checks it itself. If it is true
    /// and our money is there, the money comes home. `hint` may name a coin waiting at its door.
    pub fn ring(e: Env, who: Address, place: Address, hint: Option<Address>) {
        let (rules, mut books) = books::open(&e);
        let ours = books.place == Some(place.clone());
        let wrong = questions::ask(&e, &rules, &place, hint);
        // A closed pool is bad luck. Everything else is a broken rule.
        let broken = matches!(wrong, Some(why) if why != Refusal::ClosedOrUninsured);
        let pays_nothing = || {
            let rate = money::rate(&e, &rules, &place);
            rate.is_some_and(|rate| rate < rules.limits.floor)
        };
        if !broken && !(ours && (wrong.is_some() || pays_nothing())) {
            panic_with_error!(&e, Refusal::AllIsWell);
        }
        if broken {
            // Its time in the window starts again.
            e.storage().persistent().remove(&Key::Window(place.clone()));
        }
        let mut away = 0;
        if ours {
            if broken {
                // The one who brought us here loses the pay at risk. Half goes to the one who rang,
                // the rest back to the savers. If he rings himself, they get all of it.
                let at_risk = books.ripe + books.fresh;
                let reward = if books.helper == Some(who.clone()) { 0 } else { at_risk / 2 };
                books::set_free(&e, &who, reward);
                books.total -= at_risk - reward;
                (books.ripe, books.fresh, books.helper) = (0, 0, None);
            }
            let all = money::worth(&e, &rules, &books);
            let out = all - books.loose;
            money::take_out(&e, &rules, &mut books, out + 1);
            away = Self::count(&e, &rules, &mut books, all);
        }
        books::close(&e, &books);
        let why = wrong.map_or(0, |refusal| refusal as u32);
        Rang { place, who, why, away, home: books.loose }.publish(&e);
    }

    /// A helper's pay becomes ordinary shares once it is out of danger: earned in a place we have
    /// left whole, or long enough ago. Returns the shares.
    pub fn collect(e: Env, helper: Address) -> i128 {
        let (rules, mut books) = books::open(&e);
        let now = e.ledger().timestamp();
        if books.helper == Some(helper.clone()) && now >= books.turn + rules.limits.pay_lock {
            books::set_free(&e, &helper, books.ripe);
            (books.ripe, books.fresh, books.turn) = (books.fresh, 0, now);
        }
        let shares = books::free_of(&e, &helper);
        if shares > 0 {
            e.storage().persistent().remove(&Key::Free(helper.clone()));
            books::give(&e, &helper, shares);
        }
        books::close(&e, &books);
        shares
    }

    // ----------------------------------------------------------------------- anyone may look

    /// 0 if every answer is right, or the number of the first question that went wrong (1 to 6).
    pub fn ask(e: Env, place: Address, hint: Option<Address>) -> u32 {
        let (rules, _) = books::open(&e);
        questions::ask(&e, &rules, &place, hint).map_or(0, |refusal| refusal as u32)
    }

    pub fn rules(e: Env) -> Rules {
        books::open(&e).0
    }

    pub fn books(e: Env) -> Books {
        books::open(&e).1
    }

    /// Everything the safe holds, in dollars with 7 decimals.
    pub fn worth(e: Env) -> i128 {
        let (rules, books) = books::open(&e);
        money::worth(&e, &rules, &books)
    }

    /// The most the safe may be worth today when somebody puts money in.
    pub fn roof(e: Env) -> i128 {
        books::roof(&e, &books::open(&e).0)
    }

    /// What a saver would get today.
    pub fn claim(e: Env, who: Address) -> i128 {
        let (rules, books) = books::open(&e);
        books::shares_of(&e, &who) * money::worth(&e, &rules, &books) / books.total
    }

    pub fn shares(e: Env, who: Address) -> i128 {
        books::shares_of(&e, &who)
    }

    /// Pay that waits for this helper.
    pub fn free(e: Env, helper: Address) -> i128 {
        books::free_of(&e, &helper)
    }

    /// What a place really paid a year, over at least the last week.
    pub fn paid(e: Env, place: Address) -> i128 {
        let (rules, _) = books::open(&e);
        money::paid(&e, &rules, &place)
    }

    pub fn window(e: Env, place: Address) -> Option<Window> {
        e.storage().persistent().get(&Key::Window(place))
    }

    /// Where this saver's money goes when it leaves.
    pub fn exit(e: Env, who: Address) -> Address {
        books::exit_of(&e, &who)
    }
}

impl OpenSafe {
    /// The count after every move. Remembers which part is away, and returns how much that is.
    fn count(e: &Env, rules: &Rules, books: &mut Books, before: i128) -> i128 {
        let after = money::worth(e, rules, books);
        if after + DUST < before {
            panic_with_error!(e, Refusal::MoneyIsMissing);
        }
        let away = after - books.loose;
        books.part = away * WHOLE / after;
        away
    }
}

//! The attacks of the stress test on 29 December 2026. Three of them worked, and must fail now. The one whose
//! name begins with `open_` still works: it shows an open hole, and the README names it.
//! `cargo test -p attacks --test hostile_tests -- --nocapture` prints the numbers.
use attacks::thieves::*;
use attacks::*;
use soroban_sdk::{contract, contractimpl, vec};

/// A price list that knows prices, but cannot say for which coins.
#[contract]
struct DumbList;
#[contractimpl]
impl DumbList {
    pub fn decimals(_e: soroban_sdk::Env) -> u32 {
        7
    }
}

/// How much of the savings is lent out, in percent.
fn away(w: &World) -> f64 {
    let all = w.safe.worth();
    (all - w.safe.books().loose) as f64 * 100.0 / all as f64
}

/// Somebody puts money in and takes all of it out again, in the same ledger. Returns what the visit cost him.
fn in_and_out(w: &World, dollars: i128) -> i128 {
    let visitor = w.rich(dollars);
    let safe = w.safe.mock_all_auths();
    safe.join(&visitor, &(dollars * USD), &visitor);
    safe.leave(&visitor, &w.safe.shares(&visitor));
    dollars * USD - w.cash.balance(&visitor)
}

// ------------------------------------------------------------------------------ closed: in and out

#[test]
fn a_big_visit_does_not_stop_the_savings_from_earning() {
    let MovedIn { w, .. } = moved_in(false);
    for dollars in [1_000, 1_000_000, 10_000_000] {
        let cost = in_and_out(&w, dollars);
        println!(
            "${dollars} in and out: {:.2}% away, and it cost the visitor {cost} stroops",
            away(&w)
        );
        assert!((79.99..80.01).contains(&away(&w)), "{:.2}% away after ${dollars}", away(&w));
        assert!((0..=2).contains(&cost));
    }
}

#[test]
fn many_small_visits_do_not_stop_it_either() {
    let MovedIn { w, .. } = moved_in(false);
    for _ in 0..20 {
        in_and_out(&w, 10_000);
    }
    println!("after 20 visits with a tenth each: {:.2}% away", away(&w));
    assert!((79.99..80.01).contains(&away(&w)));
}

/// Paying from home first would fix the two above, and open this: the whole ramp of the first weeks.
#[test]
fn a_visit_around_the_first_move_does_not_send_more_than_the_first_week_allows() {
    let w = world();
    w.saver(100_000);
    w.safe.note(&w.good.address);
    w.days(7);
    let whale = w.rich(1_000_000);
    let safe = w.safe.mock_all_auths();
    safe.join(&whale, &(1_000_000 * USD), &whale);
    w.safe.carry(&w.good.address, &whale);
    safe.leave(&whale, &w.safe.shares(&whale));
    println!("a whale in and out around the first move: {:.2}% away", away(&w));
    assert!((9.99..10.01).contains(&away(&w)));
}

/// Money that never left home can always be taken out again, also when the pool has no cash.
#[test]
fn an_empty_pool_does_not_lock_what_never_went_there() {
    let MovedIn { w, p, .. } = moved_in(false);
    let anna = w.saver(1_000);
    w.mint(&w.xlm.address, &w.thief, 100_000_000 * USD);
    w.grab(&p, &w.thief, &w.xlm.address, 100_000_000 * USD);
    w.others_run_first(&p);
    let shares = w.safe.shares(&anna);
    w.safe.mock_all_auths().leave(&anna, &(shares * 99 / 100));
    assert!(w.cash.balance(&anna) >= 989 * USD);
}

/// Interest makes the part that is away grow a little. A saver who leaves then still gets his part of both.
#[test]
fn home_never_pays_less_than_its_part() {
    let MovedIn { w, p, .. } = moved_in(false);
    let whale = w.saver(50_000);
    w.safe.note(&p.address);
    w.safe.carry(&p.address, &w.stranger());
    w.weeks(40);
    let before = away(&w);
    assert!(before > 80.3);
    w.safe.mock_all_auths().leave(&whale, &(w.safe.shares(&whale) / 2));
    assert!((away(&w) - before).abs() < 0.0001);
}

// ------------------------------------------------------------------------------ closed: the helper's pay

/// What the savings away earned above the old pool since the helper brought them, in dollars, and what the helper
/// got for it: at risk, waiting and collected.
fn pay_after(w: &World, helper: &Address, start: (i128, i128, u64), base: i128) -> (f64, f64) {
    let (meter, was, since) = start;
    let grown = w.good.get_reserve(&w.cash.address).data.b_rate as f64 / meter as f64 - 1.0;
    let years = (w.e.ledger().timestamp() - since) as f64 / 31_536_000.0;
    let extra = was as f64 * (grown - base as f64 / 1e7 * years) / 1e7;
    let books = w.safe.books();
    let shares = books.ripe + books.fresh + w.safe.free(helper) + w.safe.shares(helper);
    (extra, shares as f64 * w.safe.worth() as f64 / books.total as f64 / 1e7)
}

/// The rate jumps up for a day and falls below the old pool's for six, ten weeks long. Returns the savers' gain
/// and the helper's pay after the bad weeks, and again after twelve good weeks.
fn swings(asks_every_time: bool) -> [(f64, f64); 2] {
    let w = world();
    w.saver(100_000);
    let helper = w.stranger();
    w.weeks(9);
    w.safe.carry(&w.first.address, &w.stranger());
    w.weeks(1);
    w.safe.carry(&w.good.address, &helper);
    let base = w.safe.books().base;
    let meter = w.good.get_reserve(&w.cash.address).data.b_rate;
    let start = (meter, w.safe.worth() - w.safe.books().loose, w.e.ledger().timestamp());
    w.mint(&w.cash.address, &w.bank, 10_000_000 * USD);
    for _ in 0..10 {
        w.days(1);
        if asks_every_time {
            w.safe.collect(&helper);
        }
        assert!(request(&w.good, &w.bank, &[(REPAY, &w.cash.address, ALL / 1000)]));
        w.days(6);
        if asks_every_time {
            w.safe.collect(&helper);
        }
        assert!(request(&w.good, &w.bank, &[(BORROW, &w.cash.address, 800_000 * USD)]));
    }
    let bad = pay_after(&w, &helper, start, base);
    for _ in 0..12 {
        w.days(7);
        if asks_every_time {
            w.safe.collect(&helper);
        }
    }
    [bad, pay_after(&w, &helper, start, base)]
}

#[test]
fn a_helper_earns_nothing_while_the_savers_are_behind() {
    for asks_every_time in [false, true] {
        let [(lost, pay), (gained, later)] = swings(asks_every_time);
        println!("asks every time: {asks_every_time}. Savers {lost:.4}, helper {pay:.4}. Later: savers {gained:.4}, helper {later:.4}");
        assert!(lost < -10.0 && gained > 10.0);
        assert!(pay < 0.01, "the savers are ${lost:.2} behind, and the helper got ${pay:.4}");
        assert!(
            (later - gained / 10.0).abs() < 0.02 + gained / 1000.0,
            "a tenth of ${gained:.4}, not ${later:.4}"
        );
    }
}

#[test]
fn a_new_helper_does_not_inherit_what_another_place_lost() {
    let w = world();
    w.saver(100_000);
    let (one, two) = (w.stranger(), w.stranger());
    w.weeks(9);
    w.safe.carry(&w.first.address, &w.stranger());
    w.weeks(1);
    w.safe.carry(&w.good.address, &one);
    w.mint(&w.cash.address, &w.bank, 10_000_000 * USD);
    assert!(request(&w.good, &w.bank, &[(REPAY, &w.cash.address, ALL / 1000)]));
    w.weeks(3);
    assert!(w.safe.books().short > USD);
    w.safe.carry(&w.first.address, &two);
    assert_eq!((w.safe.books().short, w.safe.books().helper), (0, Some(two)));
}

// -------------------------------------------------------------------------- closed: the guilty helper

/// A helper has brought the safe to a pool whose boss then breaks a rule. Somebody rings. Returns the pay that was
/// at risk, what the helper can collect, what the one who rang can collect, and what the savers got, in shares.
fn broken_pool(who_rings: impl Fn(&World, &Address) -> Address) -> (i128, i128, i128, i128) {
    let MovedIn { w, p, helper } = moved_in(true);
    w.days(20);
    let before = w.safe.books();
    let fake = overpriced_coin(&w);
    p.mock_all_auths().queue_set_reserve(&fake, &rules_for(2));
    let who = who_rings(&w, &helper);
    w.safe.ring(&who, &p.address, &Some(fake));
    let books = w.safe.books();
    assert_eq!((books.ripe, books.fresh, &books.helper), (0, 0, &None));
    let guilty = w.safe.collect(&helper);
    let ringer = if who == helper { 0 } else { w.safe.collect(&who) };
    (before.ripe + before.fresh, guilty, ringer, before.total - w.safe.books().total)
}

#[test]
fn a_helper_who_rings_his_own_bell_gets_nothing() {
    let (at_risk, guilty, _, savers) = broken_pool(|_, helper| helper.clone());
    println!("{at_risk} shares at risk: the guilty helper collects {guilty}, and {savers} go back to the savers");
    assert!(at_risk > 0);
    assert_eq!((guilty, savers), (0, at_risk));
}

/// No contract can tell two addresses of one person apart. So whoever rings gets half, and the other half goes back
/// to the savers: breaking the rules costs the helper at least that, whatever name he rings under.
#[test]
fn somebody_else_who_rings_gets_half_and_the_savers_get_the_other() {
    let (at_risk, guilty, ringer, savers) = broken_pool(|w, _| w.stranger());
    assert!(at_risk > 0);
    assert_eq!((guilty, ringer, savers), (0, at_risk / 2, at_risk - at_risk / 2));
}

// ------------------------------------------------------------------------- closed: too big for a pool

/// How much of a pool is ours, in percent.
fn our_part(w: &World, pool: &pool::Client) -> f64 {
    let data = pool.get_reserve(&w.cash.address).data;
    let ours = w.safe.worth() - w.safe.books().loose;
    ours as f64 * 100.0 / (data.b_supply * data.b_rate / 1_000_000_000_000) as f64
}

/// A thief makes the pool big for one moment, and lets the safe move in just then.
#[contract]
pub struct Flash;
#[contractimpl]
impl Flash {
    pub fn go(e: Env, safe: Address, place: Address, cash: Address, amount: i128) {
        let me = e.current_contract_address();
        let pool = pool::Client::new(&e, &place);
        let wish = |request_type: u32, amount: i128| {
            vec![&e, pool::Request { request_type, address: cash.clone(), amount }]
        };
        pool.submit(&me, &me, &me, &wish(SUPPLY, amount));
        OpenSafeClient::new(&e, &safe).carry(&place, &me);
        pool.submit(&me, &me, &me, &wish(WITHDRAW, ALL));
    }
}

/// It still works, but it does not last: whoever looks next cuts us back to a quarter.
#[test]
fn one_transaction_can_pass_the_quarter_limit_and_the_next_visitor_repairs_it() {
    let w = world();
    w.saver(100_000);
    let small = w.pool(&w.thief, &w.prices.address, &w.coins(), REAL, 2_000_000, true);
    lend(&small, &w.bank, &w.cash, &w.xlm, 10_000, 8_500);
    w.tie(&small, &w.thief);
    for _ in 0..8 {
        w.safe.note(&small.address);
        w.days(7);
    }
    w.safe.note(&small.address);
    let honest = w.safe.try_carry(&small.address, &w.thief);
    assert_eq!(refusal(honest), Refusal::WeWouldBeTooBig);
    let flash = w.e.register(Flash, ());
    w.mint(&w.cash.address, &flash, 300_000 * USD);
    w.e.mock_all_auths_allowing_non_root_auth();
    let flash = FlashClient::new(&w.e, &flash);
    flash.go(&w.safe.address, &small.address, &w.cash.address, &(300_000 * USD));
    w.e.set_auths(&[]);
    let (had, before) = (our_part(&w, &small), w.safe.worth());
    assert!(had > 80.0);
    w.safe.trim();
    println!("we were {had:.1}% of the pool, and after one visit {:.1}%", our_part(&w, &small));
    assert!((24.9..=25.01).contains(&our_part(&w, &small)));
    assert!(before - w.safe.worth() <= 4);
    assert_eq!(refusal(w.safe.try_trim()), Refusal::AllIsWell);
}

/// A pool of $240,000 with $80,000 of ours in it, just inside the limit.
fn snug<'a>() -> (World<'a>, pool::Client<'a>, Address) {
    let w = world();
    w.saver(100_000);
    let p = w.pool(&w.team, &w.prices.address, &w.coins(), REAL, 2_000_000, true);
    lend(&p, &w.bank, &w.cash, &w.xlm, 170_000, 130_000);
    let whale = w.rich(75_000);
    assert!(request(&p, &whale, &[(SUPPLY, &w.cash.address, 75_000 * USD)]));
    let more = [(PLEDGE, &w.xlm.address, 1_000_000 * USD), (BORROW, &w.cash.address, 60_000 * USD)];
    assert!(request(&p, &w.bank, &more));
    for _ in 0..8 {
        w.safe.note(&p.address);
        w.days(7);
    }
    w.safe.note(&p.address);
    w.safe.carry(&p.address, &w.thief);
    assert!((24.0..25.0).contains(&our_part(&w, &p)), "{}", our_part(&w, &p));
    (w, p, whale)
}

/// The same limit when others leave the pool: nobody has to break a rule for us to become too big.
#[test]
fn when_others_leave_a_pool_we_are_cut_back_to_a_quarter() {
    let (w, p, whale) = snug();
    assert!(request(&p, &w.bank, &[(REPAY, &w.cash.address, 150_000 * USD)]));
    assert!(request(&p, &whale, &[(WITHDRAW, &w.cash.address, ALL)]));
    assert_eq!(refusal(w.safe.try_trim()), Refusal::AllIsWell); // 32%, not far above
    assert!(request(&p, &w.bank, &[(WITHDRAW, &w.cash.address, 70_000 * USD)]));
    assert!(our_part(&w, &p) > 40.0);
    let left = w.safe.trim();
    assert_eq!(left, w.safe.worth() - w.safe.books().loose);
    assert!((24.9..=25.01).contains(&our_part(&w, &p)));
}

/// A lender with three tenths of the pool steps out for a moment, and calls. The savings go on earning.
#[test]
fn a_big_lender_cannot_send_the_savings_home_by_stepping_out() {
    let (w, p, whale) = snug();
    let had = away(&w);
    assert!(request(&p, &whale, &[(WITHDRAW, &w.cash.address, ALL)]));
    assert_eq!(refusal(w.safe.try_trim()), Refusal::AllIsWell);
    assert!(request(&p, &whale, &[(SUPPLY, &w.cash.address, 75_000 * USD)]));
    assert_eq!(away(&w), had);
}

#[test]
fn there_is_nothing_to_cut_at_home_and_nothing_where_all_is_lent_out() {
    let w = world();
    w.saver(100_000);
    assert_eq!(refusal(w.safe.try_trim()), Refusal::NothingToMove);
    let (w, p, whale) = snug();
    assert!(request(&p, &whale, &[(WITHDRAW, &w.cash.address, ALL)]));
    w.others_run_first(&p);
    assert!(our_part(&w, &p) > 40.0);
    w.safe.trim(); // takes the little that is left in the till
    assert!(our_part(&w, &p) > 40.0);
    assert_eq!(refusal(w.safe.try_trim()), Refusal::NoCashThereNow);
}

// ---------------------------------------------------- closed: the hidden coin. The last test is still open

/// The thief's pool, with tied hands, eight weeks in the window, and `coin` waiting at its door.
fn pool_that_hides<'a>(w: &World<'a>, coin: &Address) -> pool::Client<'a> {
    let p = w.busy_pool(&w.thief, REAL, 800_000);
    p.mock_all_auths().queue_set_reserve(coin, &rules_for(2));
    w.tie(&p, &w.thief);
    for _ in 0..8 {
        w.safe.note(&p.address);
        w.days(7);
    }
    w.safe.note(&p.address);
    p
}

/// A coin that waits at a pool's door used to be found only if somebody named it. With a wrong price on the
/// shared list it cost the savers $80,000 of $100,000. Now the safe asks about every coin on that list.
#[test]
fn a_hidden_coin_with_a_price_is_found_without_anybody_naming_it() {
    let w = world();
    w.saver(100_000);
    let p = pool_that_hides(&w, &overpriced_coin(&w));
    assert_eq!(refusal(w.safe.try_carry(&p.address, &w.thief)), Refusal::RulesCanChange);
    assert_eq!(w.safe.books().loose, w.safe.worth()); // nothing ever left home
                                                      // Asking for real finishes the change, and then everybody can see the coin.
    assert_eq!(w.safe.ask(&p.address, &None), Refusal::RulesCanChange as u32);
    assert_eq!(w.safe.ask(&p.address, &None), Refusal::StrangeCoin as u32);
}

/// A coin without a price can hide, and do no harm. When it gets a price, the bell rings without its name.
#[test]
fn a_hidden_coin_that_gets_a_price_later_rings_the_bell() {
    let w = world();
    w.saver(100_000);
    let coin = w.new_coin(&w.thief);
    w.mint(&coin, &w.thief, 1_000_000 * USD);
    let p = pool_that_hides(&w, &coin);
    assert_eq!(w.safe.ask(&p.address, &None), 0);
    w.safe.carry(&p.address, &w.thief);
    assert_eq!(away(&w).round(), 80.0);
    w.prices.set(&coin, &(1_000_000 * USD));
    w.safe.ring(&w.bank, &p.address, &None);
    assert!(w.safe.books().loose > 99_999 * USD);
    assert_eq!(w.safe.books().place, None);
}

/// Naming such a coin works before it has a price, too.
#[test]
fn a_hidden_coin_without_a_price_can_be_named() {
    let w = world();
    w.saver(100_000);
    let coin = w.new_coin(&w.thief);
    let p = pool_that_hides(&w, &coin);
    w.safe.carry(&p.address, &w.thief);
    w.safe.ring(&w.bank, &p.address, &Some(coin));
    assert!(w.safe.books().loose > 99_999 * USD);
}

/// A pool that was caught starts its week again, even if the safe alone would find nothing wrong with it.
#[test]
fn a_pool_that_was_caught_waits_a_week_again() {
    let w = world();
    w.saver(100_000);
    let coin = w.new_coin(&w.thief);
    let p = w.busy_pool(&w.thief, REAL, 800_000);
    p.mock_all_auths().queue_set_reserve(&coin, &rules_for(2));
    w.tie(&p, &w.thief);
    w.safe.note(&p.address);
    w.days(6);
    w.safe.ring(&w.bank, &p.address, &Some(coin));
    w.days(2);
    assert_eq!(w.safe.ask(&p.address, &None), 0);
    assert_eq!(refusal(w.safe.try_carry(&p.address, &w.thief)), Refusal::NotAWeekInTheWindow);
}

/// A price list that cannot say what is on it cannot be checked, so no safe begins with one.
#[test]
fn a_price_list_that_cannot_name_its_coins_is_refused() {
    let w = world();
    let dumb = w.e.register(DumbList, ());
    let p = w.pool(&w.team, &dumb, &w.coins(), REAL, 2_000_000, true);
    w.mint(&w.cash.address, &w.team, USD);
    w.e.mock_all_auths_allowing_non_root_auth();
    let trusted = w.safe.rules().trusted;
    let args = (w.team.clone(), p.address.clone(), w.cash.address.clone(), trusted, limits());
    let made =
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| w.e.register(OpenSafe, args)));
    assert!(made.is_err());
}

/// Forty coins are the most the safe checks. One transaction on the main network may use 400 million instructions,
/// 40 MB and 400 entries, so there is room to spare.
#[test]
fn the_longest_price_list_fits_into_one_transaction() {
    let w = world();
    w.saver(100_000);
    w.weeks(3);
    for _ in 0..38 {
        w.prices.set(&w.new_coin(&w.team), &USD);
    }
    w.safe.carry(&w.good.address, &w.thief);
    let used = w.e.cost_estimate().resources();
    let entries = used.memory_read_entries + used.disk_read_entries + used.write_entries;
    println!("{} million instructions, {entries} entries", used.instructions / 1_000_000);
    assert!(used.instructions < 200_000_000 && used.mem_bytes < 30_000_000 && entries < 150);
}

/// The list grew so long that one call could not check it any more. Then nothing moves there, and what is there
/// comes home: better at home than unchecked.
#[test]
fn a_price_list_that_is_too_long_to_check_sends_us_home() {
    let MovedIn { w, p, .. } = moved_in(true);
    assert_eq!(w.safe.ask(&p.address, &None), 0);
    for _ in 0..41 {
        w.prices.set(&w.new_coin(&w.team), &USD);
    }
    assert_eq!(w.safe.ask(&p.address, &None), Refusal::OtherPriceList as u32);
    w.safe.ring(&w.bank, &p.address, &None);
    assert_eq!(w.safe.books().place, None);
}

/// OPEN. The one race that is left: the list gets the coin and its wrong price, and the thief is there before
/// anybody rings. Only a second, independent price list would stop that.
#[test]
fn open_a_wrong_price_that_comes_later_is_a_race() {
    let w = world();
    w.saver(100_000);
    let coin = w.new_coin(&w.thief);
    w.mint(&coin, &w.thief, 1_000_000 * USD);
    let p = pool_that_hides(&w, &coin);
    w.safe.carry(&p.address, &w.thief);
    w.prices.set(&coin, &(1_000_000 * USD));
    p.set_reserve(&coin);
    w.grab(&p, &w.thief, &coin, 1_000 * USD);
    w.others_run_first(&p);
    w.safe.ring(&w.bank, &p.address, &None);
    println!("open: ${} of $100,000 came home", w.safe.books().loose / USD);
    assert!(w.safe.books().loose < 21_000 * USD);
}

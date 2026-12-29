//! The attacks of the stress test on 29 December 2026. Three of them worked, and must fail now. The others still
//! work: those tests show an open hole, and the README names it.
//! `cargo test -p attacks --test hostile_tests -- --nocapture` prints the numbers.
use attacks::thieves::*;
use attacks::*;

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

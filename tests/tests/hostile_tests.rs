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

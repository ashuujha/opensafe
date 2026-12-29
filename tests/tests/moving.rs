//! How money moves when everybody is honest, and when somebody only pretends.
use attacks::thieves::*;
use attacks::*;

#[test]
fn a_week_in_the_window_then_a_little_then_more_and_never_all() {
    let w = world();
    let (anna, helper, place) = (w.saver(100_000), w.stranger(), &w.good.address);
    assert_eq!(refusal(w.safe.try_carry(place, &helper)), Refusal::NotAWeekInTheWindow);
    w.safe.note(place);
    w.pass(WEEK - 5);
    assert_eq!(refusal(w.safe.try_carry(place, &helper)), Refusal::NotAWeekInTheWindow);
    w.pass(5);
    let mut last = 0;
    for week in 1..=10 {
        w.safe.carry(place, &helper);
        let all = w.safe.worth();
        let away = all - w.safe.books().loose;
        println!("week {week}: {:.2}% is away", away as f64 * 100.0 / all as f64);
        assert!(away * 100 / all <= 80 && away >= last);
        if week <= 8 {
            assert!((away * 1000 / all - week * 100).abs() <= 2);
        }
        last = away;
        w.safe.note(place);
        w.days(7);
    }
    let claim = w.safe.claim(&anna);
    assert!(claim > 100_000 * USD);
    w.safe.mock_all_auths().leave(&anna, &w.safe.shares(&anna));
    assert!((w.cash.balance(&anna) - claim).abs() <= 2);
}

#[test]
fn a_move_must_pay_more() {
    let w = world();
    let helper = w.stranger();
    w.saver(100_000);
    w.weeks(9); // both have stood in the window long enough
    w.safe.carry(&w.first.address, &helper);
    w.weeks(1);
    w.safe.carry(&w.good.address, &helper);
    assert_eq!(w.safe.books().place, Some(w.good.address.clone()));
    assert!(w.first.get_positions(&w.safe.address).supply.is_empty());
    w.weeks(1);
    let back = w.safe.try_carry(&w.first.address, &helper);
    assert_eq!(refusal(back), Refusal::DoesNotPayMore);
}

#[test]
fn we_never_become_too_big_for_a_place() {
    let w = world();
    w.saver(3_000_000);
    w.weeks(9);
    let answer = w.safe.try_carry(&w.good.address, &w.stranger());
    assert_eq!(refusal(answer), Refusal::WeWouldBeTooBig);
}

/// A place may pay enough today, and not enough any more once our own money is in it.
#[test]
fn our_own_weight_counts() {
    let w = world();
    w.saver(390_000);
    w.weeks(9);
    w.safe.carry(&w.first.address, &w.stranger());
    w.weeks(1);
    let a_bit_better = Curve { base: 130_000, one: 130_000, util: 7_000_000, ..REAL };
    let near = w.busy_pool(&w.team, a_bit_better, 700_000);
    for _ in 0..9 {
        w.safe.note(&near.address);
        w.weeks(1);
    }
    w.safe.note(&near.address);
    let (here, there) = (w.safe.paid(&w.first.address), w.safe.paid(&near.address));
    assert!(there > here + limits().margin);
    let answer = w.safe.try_carry(&near.address, &w.stranger());
    assert_eq!(refusal(answer), Refusal::DoesNotPayMore);
}

/// A place that pays next to nothing is not worth leaving home for.
#[test]
fn a_place_must_be_worth_the_risk() {
    let w = world();
    w.saver(100_000);
    let quiet = w.busy_pool(&w.team, LOW, 100_000); // only a tenth of its money is lent out
    w.safe.note(&quiet.address);
    w.days(7);
    assert!(w.safe.paid(&quiet.address) < limits().floor);
    let answer = w.safe.try_carry(&quiet.address, &w.stranger());
    assert_eq!(refusal(answer), Refusal::DoesNotPayMore);
}

/// The last line of defence. Suppose that somebody trusted a maker he should not have trusted, and that
/// its pool gives six good answers and then keeps one dollar in a hundred. The count finds it.
#[test]
fn a_pool_that_keeps_a_little_is_caught_by_the_count() {
    let w = world();
    let maker = w.e.register(YesMaker, ());
    let leaky = w.e.register(LeakyPool, (w.good.address.clone(),));
    let trusted = Trusted {
        makers: Vec::from_array(&w.e, [maker]),
        bosses: Vec::from_array(&w.e, [w.team.clone()]),
        boss_makers: Vec::new(&w.e),
    };
    let first = &w.first.address;
    let safe = make_safe(&w.e, &w.team, first, &w.cash.address, trusted, limits());
    let anna = w.rich(1_000);
    safe.mock_all_auths().join(&anna, &(1_000 * USD), &anna);
    safe.note(&leaky);
    w.days(7);
    assert_eq!(safe.ask(&leaky, &None), 0);
    assert_eq!(refusal(safe.try_carry(&leaky, &w.stranger())), Refusal::MoneyIsMissing);
    assert_eq!((safe.books().place, w.cash.balance(&leaky)), (None, 0)); // everything is undone
    assert_eq!(safe.claim(&anna), 1_000 * USD);
}

/// Somebody reads the meter every day. That does not make the week shorter.
#[test]
fn many_readings_do_not_make_a_week() {
    let w = world();
    w.saver(100_000);
    let place = &w.good.address;
    for _ in 0..4 {
        w.safe.note(place);
        w.days(1);
    }
    let answer = w.safe.try_carry(place, &w.stranger());
    assert_eq!(refusal(answer), Refusal::NotAWeekInTheWindow);
    w.days(3);
    w.safe.carry(place, &w.stranger());
}

/// An average over many weeks says little about today, so a reading grows too old after five.
#[test]
fn an_old_reading_does_not_count() {
    let w = world();
    w.saver(100_000);
    let place = &w.good.address;
    w.safe.note(place);
    w.days(36);
    let answer = w.safe.try_carry(place, &w.stranger());
    assert_eq!(refusal(answer), Refusal::NotAWeekInTheWindow);
    w.safe.note(place);
    w.days(7);
    w.safe.carry(place, &w.stranger());
}

/// A thief pumps the rate for a minute. The meter does not care about minutes.
#[test]
fn a_pumped_rate_moves_nobody() {
    let w = world();
    w.saver(100_000);
    let quiet = w.busy_pool(&w.team, LOW, 100_000);
    for _ in 0..9 {
        w.safe.note(&quiet.address);
        w.weeks(1);
    }
    w.safe.note(&quiet.address);
    w.days(1);
    w.safe.carry(&w.good.address, &w.stranger());
    w.mint(&w.xlm.address, &w.thief, 100_000_000 * USD);
    let pump = [
        (PLEDGE, &w.xlm.address, 100_000_000 * USD),
        (BORROW, &w.cash.address, 795_000 * USD), // nearly everything, at the highest price
    ];
    assert!(request(&quiet, &w.thief, &pump));
    w.pass(60);
    let answer = w.safe.try_carry(&quiet.address, &w.thief);
    assert_eq!(refusal(answer), Refusal::DoesNotPayMore);
}

#[test]
fn a_move_out_of_an_empty_place_is_all_or_nothing() {
    let w = world();
    w.saver(100_000);
    w.weeks(9);
    w.safe.carry(&w.first.address, &w.stranger());
    w.weeks(1);
    w.mint(&w.xlm.address, &w.thief, 100_000_000 * USD);
    w.grab(&w.first, &w.thief, &w.xlm.address, 100_000_000 * USD);
    w.others_run_first(&w.first);
    w.pass(5);
    let before = w.safe.books();
    let answer = w.safe.try_carry(&w.good.address, &w.thief);
    assert_eq!(refusal(answer), Refusal::NoCashThereNow);
    assert_eq!(w.safe.books(), before);
}

/// Most people's savings lie in Blend's old pool as collateral. One signature brings them here.
#[test]
fn one_signature_out_of_a_closed_pool() {
    let w = world();
    let (anna, boris, vault) = (w.rich(700), w.rich(300), w.stranger());
    assert!(request(&w.first, &anna, &[(PLEDGE, &w.cash.address, 700 * USD)]));
    assert!(request(&w.first, &boris, &[(SUPPLY, &w.cash.address, 300 * USD)]));
    w.days(30);
    w.first.mock_all_auths().set_status(&4); // frozen
    let safe = w.safe.mock_all_auths();
    safe.move_in(&anna, &w.first.address, &vault);
    assert!(w.safe.claim(&anna) >= 700 * USD);
    assert!(w.first.get_positions(&anna).collateral.is_empty());
    safe.move_in(&boris, &w.first.address, &boris);
    assert!(w.safe.claim(&boris) >= 300 * USD);
    safe.leave(&anna, &w.safe.shares(&anna));
    assert!(w.cash.balance(&vault) >= 700 * USD);
    w.assert_books(&[anna, boris], &[]);
}

/// A safe that could send everything away, or whose weeks are over at once, is not made at all.
#[test]
fn limits_must_make_sense() {
    assert!(limits().make_sense());
    assert!(!Limits { most: 100 * PERCENT, ..limits() }.make_sense());
    assert!(!Limits { fee: 101 * PERCENT, ..limits() }.make_sense());
    assert!(!Limits { floor: -1, ..limits() }.make_sense());
    assert!(!Limits { week: 0, ..limits() }.make_sense());
}

/// The demo page's own story: a pool that is closed to new loans, where nobody borrows and savings earn
/// nothing. One signature moves them into the safe.
#[test]
fn one_tap_out_of_a_pool_that_is_closed_to_new_loans() {
    let w = world();
    let dollars = [w.coins()[1].clone()];
    let old = w.pool(&w.stranger(), &w.prices.address, &dollars, REAL, 2_000_000, false);
    old.mock_all_auths().set_status(&2); // on ice: no new loans, and savings may still come and go
    let anna = w.rich(1_000);
    assert!(request(&old, &anna, &[(SUPPLY, &w.cash.address, 1_000 * USD)]));
    w.days(30);
    assert_eq!(old.get_reserve(&w.cash.address).data.b_rate, opensafe::METER); // it paid nothing
    w.safe.mock_all_auths().move_in(&anna, &old.address, &anna);
    assert!(old.get_positions(&anna).supply.is_empty());
    assert!(w.safe.claim(&anna) >= 1_000 * USD - 1);
    w.assert_books(&[anna], &[]);
}

/// What one visit costs does not depend on how many people share the safe.
#[test]
fn a_visit_costs_the_same_for_one_and_for_a_hundred() {
    let fees = [1, 100].map(|savers| {
        let w = world();
        let (helper, place) = (w.stranger(), &w.good.address);
        (0..savers).for_each(|_| drop(w.saver(1_000)));
        w.safe.note(place);
        cost(&w.e, "the first reading of a meter");
        w.days(7);
        w.safe.carry(place, &helper);
        let fee = cost(&w.e, &format!("the first visit, {savers} savers"));
        w.safe.note(place);
        w.days(7);
        w.safe.carry(place, &helper);
        cost(&w.e, "a later visit");
        fee
    });
    assert!((fees[0] - fees[1]).abs() < fees[0] / 20);
}

//! The six questions hold on every day after. If an answer goes wrong, anyone may ring the bell, and
//! the money comes home.
use attacks::thieves::*;
use attacks::*;

/// The safe believed a boss who was a thief. A week before he can hurt anybody, the bell can ring.
#[test]
fn a_strange_coin_at_the_door_rings_the_bell_a_week_before_it_can_hurt() {
    let MovedIn { w, p, helper } = moved_in(true);
    let (anna, fake) = (w.stranger(), overpriced_coin(&w));
    for _ in 0..6 {
        w.days(7);
        w.safe.note(&p.address);
    }
    w.days(3);
    w.safe.collect(&helper);
    let named = Some(fake.clone());
    assert_eq!(refusal(w.safe.try_ring(&anna, &p.address, &None)), Refusal::AllIsWell);
    assert_eq!(refusal(w.safe.try_ring(&anna, &p.address, &named)), Refusal::AllIsWell);

    p.mock_all_auths().queue_set_reserve(&fake, &rules_for(2));
    let pay_at_risk = w.safe.books().ripe + w.safe.books().fresh;
    assert!(pay_at_risk > 0);
    let before = w.safe.worth();
    w.days(6);
    w.safe.ring(&anna, &p.address, &named);
    cost(&w.e, "the bell rings and the money comes home");
    let books = w.safe.books();
    assert_eq!(books.place, None);
    assert!(books.loose >= before);
    // Half of the pay at risk goes from the one who brought us there to the one who rang.
    assert!(w.safe.free(&anna) >= pay_at_risk / 2);
    assert_eq!((books.ripe, books.fresh, w.safe.free(&helper)), (0, 0, 0));

    w.days(1);
    p.set_reserve(&fake);
    assert!(w.grab(&p, &w.thief, &fake, 1_000 * USD) > 90_000 * USD);
    assert_eq!(w.safe.worth(), books.loose); // he robs the pool, and none of it is ours
    let again = w.safe.try_carry(&p.address, &helper);
    assert_eq!(refusal(again), Refusal::StrangeCoin);
}

/// Without a fresh reading nobody knows what a place pays. That is no reason to ring.
#[test]
fn a_bell_without_a_reason_stays_silent() {
    let MovedIn { w, p, .. } = moved_in(false);
    let ring = || refusal(w.safe.try_ring(&w.stranger(), &p.address, &None));
    assert_eq!(ring(), Refusal::AllIsWell);
    w.days(100);
    assert_eq!(ring(), Refusal::AllIsWell);
    w.first.mock_all_auths().set_status(&2); // another pool closes, and none of our money is there
    let other = w.safe.try_ring(&w.stranger(), &w.first.address, &None);
    assert_eq!(refusal(other), Refusal::AllIsWell);
}

/// Our first answer to a boss who changes the rules was: "there is a week's warning, and the bell brings
/// the money home." It does not, if the thief first borrows everything against good collateral. Then
/// nobody can leave, and a week later he takes his collateral back.
#[test]
fn a_weeks_warning_is_worth_nothing_when_the_door_is_blocked() {
    let MovedIn { w, p, helper } = moved_in(true);
    let fake = overpriced_coin(&w);
    p.mock_all_auths().queue_set_reserve(&fake, &rules_for(2));
    w.mint(&w.xlm.address, &w.thief, 50_000_000 * USD);
    let loot = w.grab(&p, &w.thief, &w.xlm.address, 50_000_000 * USD);
    w.others_run_first(&p);
    w.safe.ring(&helper, &p.address, &Some(fake.clone())); // it rings, and there is nothing to take home
    let stuck = w.safe.worth() - w.safe.books().loose;
    assert!(stuck > 70_000 * USD);
    w.days(7);
    p.set_reserve(&fake);
    let swap = [(PLEDGE, &fake, 100_000 * USD), (UNPLEDGE, &w.xlm.address, ALL)];
    assert!(request(&p, &w.thief, &swap));
    assert_eq!(w.xlm.balance(&w.thief), 50_000_000 * USD);
    println!("the thief keeps ${}, and ${} of ours is gone", loot / USD, stuck / USD);

    // So the safe wants a boss who cannot do this in the first place.
    let w = world();
    let p = w.pool(&w.thief, &w.prices.address, &w.coins(), REAL, 2_000_000, true);
    assert_eq!(w.safe.ask(&p.address, &None), Refusal::RulesCanChange as u32);
    w.tie(&p, &w.thief);
    assert_eq!(w.safe.ask(&p.address, &None), 0);
    w.e.set_auths(&[]);
    assert!(p.try_queue_set_reserve(&w.stranger(), &reserve(2, 1, 1, REAL)).is_err());
    assert!(p.try_propose_admin(&w.thief).is_err());
}

/// The last trick: he puts the coin at the door while he is still the boss, and has his hands tied
/// afterwards. Nothing of ours is inside yet, and there is a week to look at the papers.
#[test]
fn a_coin_hidden_before_the_hands_were_tied_is_found_in_the_window() {
    let w = world();
    w.saver(100_000);
    let (anna, fake) = (w.stranger(), overpriced_coin(&w));
    let p = w.busy_pool(&w.thief, REAL, 800_000);
    p.mock_all_auths().queue_set_reserve(&fake, &rules_for(2));
    w.tie(&p, &w.thief);
    w.safe.note(&p.address);
    w.days(6);
    w.safe.ring(&anna, &p.address, &Some(fake.clone())); // out of the window
    w.days(2);
    // The coin has a price on the shared list, so the safe finds it at the door by itself.
    let answer = w.safe.try_carry(&p.address, &w.thief);
    assert_eq!(refusal(answer), Refusal::RulesCanChange);
    w.safe.note(&p.address);
    w.days(6);
    w.safe.ring(&anna, &p.address, &Some(fake)); // the coin's week is over, so this shows it for good
    assert_eq!(w.safe.ask(&p.address, &None), Refusal::StrangeCoin as u32);
}

#[test]
fn if_nobody_rings_we_lose_what_was_there_and_no_more() {
    let MovedIn { w, p, helper } = moved_in(true);
    let (fake, home) = (overpriced_coin(&w), w.safe.books().loose);
    p.mock_all_auths().queue_set_reserve(&fake, &rules_for(2));
    w.days(7);
    p.set_reserve(&fake);
    assert!(w.grab(&p, &w.thief, &fake, 1_000 * USD) > 90_000 * USD);
    w.others_run_first(&p);
    w.safe.ring(&helper, &p.address, &None);
    assert!(w.safe.books().loose < home + 1_000 * USD);
    assert!(home >= 19_900 * USD); // the fifth that never leaves home
}

#[test]
fn the_insurers_leave_or_the_pool_closes_and_the_money_comes_home() {
    for case in ["the insurers leave", "frozen", "on ice"] {
        let MovedIn { w, p, helper } = moved_in(false);
        w.days(20);
        let (pay, before) = (w.safe.books().fresh, w.safe.worth());
        assert!(pay > 0);
        let insurance = w.blend.backstop.mock_all_auths();
        match case {
            "frozen" => p.mock_all_auths().set_status(&4),
            "on ice" => p.mock_all_auths().set_status(&2),
            _ => drop(insurance.queue_withdrawal(&w.team, &p.address, &(22_000 * USD))),
        }
        w.safe.ring(&w.stranger(), &p.address, &None);
        let books = w.safe.books();
        assert_eq!(books.place, None, "{case}");
        assert!(books.loose >= before - 1);
        assert!(w.safe.free(&helper) >= pay); // not the helper's fault: he keeps his pay
    }
}

#[test]
fn a_place_that_pays_nothing_is_not_worth_its_risk() {
    let MovedIn { w, p, .. } = moved_in(false);
    assert!(request(&p, &w.bank, &[(REPAY, &w.cash.address, 800_000 * USD)])); // all loans are paid back
    for _ in 0..3 {
        w.safe.note(&p.address);
        w.days(7);
    }
    w.safe.ring(&w.stranger(), &p.address, &None);
    assert_eq!(w.safe.books().place, None);
}

#[test]
fn when_everything_is_lent_out_we_take_what_there_is_and_come_back_for_the_rest() {
    let MovedIn { w, p, .. } = moved_in(false);
    let (all, borrower, cash) = (w.safe.worth(), w.stranger(), &w.cash.address);
    w.mint(&w.xlm.address, &borrower, 100_000_000 * USD);
    w.grab(&p, &borrower, &w.xlm.address, 50_000 * USD * 1_000);
    let left = w.cash_in(&p);
    assert!(request(&p, &w.bank, &[(WITHDRAW, cash, left - 30_000 * USD)])); // others run first
    p.mock_all_auths().set_status(&4);
    w.safe.ring(&w.stranger(), &p.address, &None);
    let books = w.safe.books();
    assert!(books.place.is_some() && books.loose < all);
    w.mint(cash, &borrower, 1_000_000 * USD);
    assert!(request(&p, &borrower, &[(REPAY, cash, 1_000_000 * USD)]));
    w.safe.ring(&w.stranger(), &p.address, &None);
    let books = w.safe.books();
    assert_eq!(books.place, None);
    assert!(books.loose >= all - 1);
}

//! What a helper earns, whom a stolen key can pay, and tricks with the price of a share.
use attacks::*;
use soroban_sdk::Symbol;

#[test]
fn the_helper_earns_from_the_gain_only_and_a_month_later() {
    let w = world();
    let (anna, one, two) = (w.saver(100_000), w.stranger(), w.stranger());
    w.weeks(9);
    w.safe.carry(&w.first.address, &one);
    w.weeks(4);
    let base = w.safe.paid(&w.first.address);
    w.safe.carry(&w.good.address, &two);
    assert_eq!(w.safe.books().base, base); // nothing for him below what the last place paid
    assert!(w.safe.free(&one) > 0); // we left the first place whole, so its helper is paid

    let meter = || w.good.get_reserve(&w.cash.address).data.b_rate as f64;
    let (claim, start) = (w.safe.claim(&anna), meter());
    let away = (w.safe.worth() - w.safe.books().loose) as f64;
    w.days(29);
    assert_eq!(w.safe.collect(&two), 0);
    w.days(1);
    assert_eq!(w.safe.collect(&two), 0); // now it turns ripe, and waits another month
    w.days(30);
    let got = w.safe.collect(&two);
    assert!(got > 0 && w.safe.shares(&two) == got);

    // He gets a tenth of what we earned above the old place, and not a tenth of everything.
    let years = 60.0 / 365.0;
    let above = meter() / start - 1.0 - base as f64 / 1e7 * years;
    let books = w.safe.books();
    let pay = (got + books.ripe + books.fresh) as f64;
    assert!((pay / (away * above * 0.1) - 1.0).abs() < 0.05);
    let anna_earns = (w.safe.claim(&anna) - claim) as f64 / claim as f64 / years;
    assert!(anna_earns > base as f64 / 1e7 * 0.8); // although a fifth of her money never leaves home
}

/// The first draft wrote pay down while somebody only looked. A helper could have looked a thousand times.
#[test]
fn looking_costs_nobody_anything() {
    let MovedIn { w, p, helper } = moved_in(false);
    w.days(30);
    let books = w.safe.books();
    for _ in 0..50 {
        w.safe.worth();
        w.safe.claim(&helper);
        w.safe.free(&helper);
        w.safe.paid(&p.address);
        w.safe.ask(&p.address, &None);
        w.safe.shares(&helper);
    }
    assert_eq!(w.safe.books(), books);
}

/// A place loses money. The helper's open pay goes first, and then everybody shares the rest of the loss.
#[test]
fn when_a_place_loses_money_the_helper_loses_first() {
    let MovedIn { w, p, helper } = moved_in(false);
    w.days(40);
    w.safe.collect(&helper);
    let anna = w.saver(1_000);
    let before = w.safe.books();
    let open_pay = before.ripe + before.fresh;
    assert!(open_pay > 0);
    let mut data = p.get_reserve(&w.cash.address).data;
    data.b_rate = data.b_rate * 9 / 10;
    w.e.as_contract(&p.address, || {
        let key = (Symbol::new(&w.e, "ResData"), w.cash.address.clone());
        w.e.storage().persistent().set(&key, &data);
    });
    let after = w.safe.books();
    assert_eq!((after.ripe, after.fresh, after.helper), (0, 0, None));
    assert_eq!(after.total, before.total - open_pay);
    let claim = w.safe.claim(&anna);
    assert!(claim > 900 * USD && claim < 950 * USD);
    w.days(20);
    assert_eq!(w.safe.books().fresh, 0); // and he earns nothing more there
}

/// Nobody gets a fresh start by sending us home and bringing us straight back.
#[test]
fn at_home_the_last_rate_is_remembered_for_a_month() {
    let w = world();
    let (one, two) = (w.stranger(), w.stranger());
    w.saver(100_000);
    w.weeks(9);
    w.safe.carry(&w.first.address, &one);
    w.weeks(2);
    w.safe.carry(&w.good.address, &two);
    let base = w.safe.books().base;
    assert!(base > 0);
    let boss = w.good.mock_all_auths();
    let close_ring_and_open = || {
        boss.set_status(&2);
        w.safe.ring(&one, &w.good.address, &None);
        boss.set_status(&3);
        w.good.update_status();
    };
    close_ring_and_open();
    w.weeks(1);
    w.safe.carry(&w.good.address, &one);
    assert_eq!(w.safe.books().base, base);
    close_ring_and_open();
    w.weeks(5);
    w.safe.carry(&w.good.address, &one);
    assert_eq!(w.safe.books().base, 0);
}

#[test]
fn when_a_place_is_empty_nobody_takes_more_than_his_part_of_what_is_at_home() {
    let MovedIn { w, p, helper } = moved_in(false);
    let (anna, borrower, cash) = (w.saver(1_000), w.stranger(), &w.cash.address);
    w.safe.carry(&p.address, &helper); // from now on anna's money is partly away, like everybody's
    w.mint(&w.xlm.address, &borrower, 100_000_000 * USD);
    w.grab(&p, &borrower, &w.xlm.address, 100_000_000 * USD);
    w.others_run_first(&p);
    let (safe, shares) = (w.safe.mock_all_auths(), w.safe.shares(&anna));
    assert!(w.safe.books().loose > 20_000 * USD); // there is money at home, and it belongs to everybody
    assert_eq!(refusal(safe.try_leave(&anna, &shares)), Refusal::NoCashThereNow);
    w.mint(cash, &borrower, 1_000_000 * USD);
    assert!(request(&p, &borrower, &[(REPAY, cash, 1_000_000 * USD)]));
    safe.leave(&anna, &shares);
    assert!(w.cash.balance(&anna) >= 1_000 * USD - 2);
}

#[test]
fn a_stolen_key_can_only_send_the_money_to_its_owner() {
    let w = world();
    let (key, vault) = (w.rich(1_000), w.stranger());
    let signed = w.safe.mock_all_auths(); // whoever holds the key signs for it
    signed.join(&key, &(1_000 * USD), &vault);
    let shares = w.safe.shares(&key);
    w.e.set_auths(&[]);
    assert!(w.safe.try_leave(&key, &(shares / 2)).is_err()); // without a signature nothing at all
    assert!(w.safe.try_set_exit(&key, &w.thief).is_err());
    assert!(w.safe.try_stop_exit(&key).is_err());

    signed.leave(&key, &(shares / 2));
    assert_eq!(w.cash.balance(&vault) / USD, 500);
    signed.set_exit(&key, &w.thief); // the thief asks for another exit, and has to wait a week
    w.days(6);
    signed.leave(&key, &(shares / 4));
    signed.stop_exit(&key); // the owner says no from his vault
    w.days(2);
    signed.leave(&key, &(shares / 4));
    assert_eq!(w.cash.balance(&vault) / USD, 1_000);
    assert_eq!((w.cash.balance(&w.thief), w.cash.balance(&key)), (0, 0));
}

/// Bringing more money along is no way to change the exit.
#[test]
fn a_stolen_key_cannot_join_again_with_another_exit() {
    let w = world();
    let (key, vault) = (w.rich(1_000), w.stranger());
    let signed = w.safe.mock_all_auths();
    signed.join(&key, &(999 * USD), &vault);
    signed.join(&key, &USD, &w.thief);
    assert_eq!(w.safe.exit(&key), vault);
    signed.leave(&key, &w.safe.shares(&key));
    assert_eq!(w.cash.balance(&vault), 1_000 * USD);
}

#[test]
fn nobody_leaves_with_more_shares_than_he_has() {
    let w = world();
    let anna = w.saver(100);
    w.saver(100);
    let (signed, shares) = (w.safe.mock_all_auths(), w.safe.shares(&anna));
    for wrong in [shares + 1, 0, -1] {
        assert_eq!(refusal(signed.try_leave(&anna, &wrong)), Refusal::NotEnoughShares);
    }
}

#[test]
fn a_new_exit_works_after_a_week() {
    let w = world();
    let (anna, vault) = (w.saver(100), w.stranger());
    let signed = w.safe.mock_all_auths();
    signed.set_exit(&anna, &vault);
    assert_eq!(w.safe.exit(&anna), anna);
    w.days(7);
    assert_eq!(w.safe.exit(&anna), vault);
    signed.leave(&anna, &w.safe.shares(&anna));
    assert_eq!(w.cash.balance(&vault), 100 * USD);
}

#[test]
fn nobody_can_blow_up_the_price_of_a_share() {
    let w = world();
    let thief = w.rich(1_000_000);
    let (safe, start) = (w.safe.mock_all_auths(), w.cash.balance(&thief));
    safe.join(&thief, &1, &thief);
    let gift = 100_000 * USD;
    w.cash.mock_all_auths().transfer(&thief, &w.safe.address, &gift); // a gift does nothing
    for _ in 0..60 {
        let _ = safe.try_join(&thief, &(w.safe.worth() * 2 - 1).clamp(1, 1_000 * USD), &thief);
        let shares = w.safe.shares(&thief);
        if shares > 1 {
            safe.leave(&thief, &(shares - 1));
        }
    }
    let anna = w.saver(150);
    assert!(w.safe.claim(&anna) >= 150 * USD - 2);
    safe.leave(&thief, &w.safe.shares(&thief));
    assert!(w.cash.balance(&thief) <= start - gift);
}

/// It cannot come to that any more. But if a share ever cost thousands of dollars, nobody would lose a
/// part of his money to rounding.
#[test]
fn if_a_share_were_ever_too_dear_the_safe_says_no() {
    let w = world();
    let anna = w.rich(1_000);
    w.e.as_contract(&w.safe.address, || {
        let mut books: Books = w.e.storage().instance().get(&Key::Books).unwrap();
        books.total = 3;
        w.e.storage().instance().set(&Key::Books, &books);
    });
    let answer = w.safe.mock_all_auths().try_join(&anna, &(USD / 2), &anna);
    assert_eq!(refusal(answer), Refusal::TooSmall);
    assert_eq!(w.cash.balance(&anna), 1_000 * USD);
}

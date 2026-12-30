//! Nobody can repair the safe, so it starts small: until it has stood for a while, it takes in only so much.
use attacks::*;

/// A safe that takes in $10,000 on the first day, and $1,000 more every week.
fn small_safe<'a>(w: &World<'a>) -> OpenSafeClient<'a> {
    let small = Limits { roof: 10_000 * USD, rise: 1_000 * USD, ..limits() };
    make_safe(&w.e, &w.team, &w.first.address, &w.cash.address, w.safe.rules().trusted, small)
}

fn join(w: &World, safe: &OpenSafeClient, dollars: i128) -> Result<Address, Refusal> {
    let who = w.rich(dollars);
    let joined = safe.mock_all_auths().try_join(&who, &(dollars * USD), &who);
    if joined.is_ok() {
        Ok(who)
    } else {
        Err(refusal(joined))
    }
}

#[test]
fn a_new_safe_takes_in_only_so_much_and_more_every_week() {
    let w = world();
    let safe = small_safe(&w);
    assert_eq!(safe.roof(), 10_000 * USD);
    assert_eq!(join(&w, &safe, 10_000).err(), Some(Refusal::TooMuchForNow)); // the first dollar is in already
    let anna = join(&w, &safe, 9_999).unwrap();
    assert_eq!(join(&w, &safe, 1).err(), Some(Refusal::TooMuchForNow));
    w.days(6);
    assert_eq!(join(&w, &safe, 1).err(), Some(Refusal::TooMuchForNow));
    w.days(1);
    assert_eq!(safe.roof(), 11_000 * USD);
    join(&w, &safe, 1_000).unwrap();
    assert_eq!(join(&w, &safe, 1).err(), Some(Refusal::TooMuchForNow));

    // A full safe never keeps anybody in, and whoever leaves makes room.
    safe.mock_all_auths().leave(&anna, &safe.shares(&anna));
    assert_eq!(w.cash.balance(&anna), 9_999 * USD);
    join(&w, &safe, 9_999).unwrap();
}

/// Moving in from an old pool is not a way around the roof, and the savings stay where they were.
#[test]
fn moving_in_does_not_go_through_the_roof() {
    let w = world();
    let safe = small_safe(&w);
    let boris = w.rich(20_000);
    assert!(request(&w.first, &boris, &[(SUPPLY, &w.cash.address, 20_000 * USD)]));
    w.e.mock_all_auths_allowing_non_root_auth();
    let moved = safe.try_move_in(&boris, &w.first.address, &boris);
    assert_eq!(refusal(moved), Refusal::TooMuchForNow);
    assert!(w.first.get_positions(&boris).supply.get(1).unwrap() > 0);
    assert_eq!(safe.worth(), opensafe::SEED);
}

/// What the savings earn may grow through the roof. Nobody is sent away for that.
#[test]
fn interest_may_grow_through_the_roof() {
    let w = world();
    let tight = Limits { roof: 10_001 * USD, ..limits() };
    let trusted = w.safe.rules().trusted;
    let safe = make_safe(&w.e, &w.team, &w.first.address, &w.cash.address, trusted, tight);
    join(&w, &safe, 10_000).unwrap();
    for _ in 0..9 {
        safe.note(&w.good.address);
        w.days(7);
    }
    safe.note(&w.good.address);
    safe.carry(&w.good.address, &w.thief);
    w.days(7);
    safe.note(&w.good.address);
    assert!(safe.worth() > safe.roof());
    safe.carry(&w.good.address, &w.thief);
}

#[test]
fn a_roof_below_the_first_dollar_makes_no_sense() {
    assert!(limits().make_sense());
    assert!(!Limits { roof: opensafe::SEED - 1, ..limits() }.make_sense());
    assert!(!Limits { rise: -1, ..limits() }.make_sense());
}

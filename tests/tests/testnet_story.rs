//! A rehearsal of what `scripts/testnet.mjs` plays on Stellar's test network, with the same numbers: a
//! week lasts a minute there, and a place may hold a quarter more after each one.
use attacks::thieves::*;
use attacks::*;

const MINUTE: u64 = 60;

#[test]
fn the_story_of_the_testnet_demo() {
    let w = world();
    let trusted = Trusted {
        makers: Vec::from_array(&w.e, [w.blend.pool_factory.address.clone()]),
        bosses: Vec::from_array(&w.e, [w.team.clone()]),
        boss_makers: Vec::from_array(&w.e, [w.bosses.address.clone()]),
    };
    let short = Limits { week: MINUTE, pay_lock: 2 * MINUTE, step: 25 * PERCENT, ..limits() };
    let safe = make_safe(&w.e, &w.team, &w.first.address, &w.cash.address, trusted, short);
    let (anna, boris, vault, helper) = (w.rich(10_000), w.rich(2_500), w.stranger(), w.stranger());
    let signed = safe.mock_all_auths();
    signed.join(&anna, &(10_000 * USD), &anna);
    signed.join(&boris, &(2_500 * USD), &vault);

    // A thief points at his own pool.
    let (thiefs_pool, _) = pool_with_a_worthless_coin(&w);
    assert_eq!(safe.ask(&thiefs_pool.address, &None), Refusal::OtherPriceList as u32);
    assert!(safe.try_carry(&thiefs_pool.address, &w.thief).is_err());

    // An honest helper points at a good one, and more goes there every minute.
    let good = &w.good.address;
    safe.note(good);
    assert_eq!(refusal(safe.try_carry(good, &helper)), Refusal::NotAWeekInTheWindow);
    for part in [25, 50, 75, 80, 80] {
        w.pass(MINUTE + 5);
        safe.carry(good, &helper);
        safe.note(good);
        let away = safe.worth() - safe.books().loose;
        assert!((away * 100 - safe.worth() * part).abs() < safe.worth());
    }
    assert!(safe.paid(good) > 4 * PERCENT);

    // The pool closes. Anyone may ring the bell.
    w.good.mock_all_auths().set_status(&2);
    safe.ring(&w.stranger(), good, &None);
    assert_eq!(safe.books().place, None);
    assert!(safe.free(&helper) > 0);

    // Everybody leaves with more than he brought, and Boris is paid at his vault.
    signed.leave(&anna, &safe.shares(&anna));
    signed.leave(&boris, &safe.shares(&boris));
    assert!(w.cash.balance(&anna) > 10_000 * USD);
    assert!(w.cash.balance(&vault) > 2_500 * USD);
}

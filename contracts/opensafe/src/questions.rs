//! The six questions. The safe asks them itself, at the door and on every day after.
use crate::types::{Refusal, Rules};
use soroban_sdk::{contractclient, contracttype, Address, Env, Symbol, Vec};

// Blend's own interfaces, read from its published chain code.
#[allow(clippy::too_many_arguments)]
pub mod pool {
    soroban_sdk::contractimport!(file = "../../vendor/blend/wasm/pool.wasm");
}
#[allow(clippy::too_many_arguments)]
pub mod factory {
    soroban_sdk::contractimport!(file = "../../vendor/blend/wasm/pool_factory.wasm");
}

#[allow(dead_code)] // only its client is used
#[contractclient(name = "BossMakerClient")]
trait BossMaker {
    fn is_boss(e: Env, who: Address) -> bool;
}

/// What a price list calls the things on it, as in Stellar's standard for them (SEP-40).
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum Listed {
    Stellar(Address),
    Other(Symbol),
}

#[allow(dead_code)] // only its client is used
#[contractclient(name = "FeedClient")]
trait Feed {
    fn assets(e: Env) -> Vec<Listed>;
}

/// A longer price list than this could not be checked in one call.
const MANY: u32 = 40;

/// Blend's own answer when a change of rules is waiting and its week is not over yet.
const NOT_YET: u32 = 1203;
/// Blend's pool status 0 and 1 are open and insured. Above that it is on ice, frozen or not set up.
const OPEN: u32 = 1;

/// Asks a place everything, and returns the first wrong answer. `hint` may name a coin that somebody
/// says is waiting at the place's door.
pub fn ask(e: &Env, rules: &Rules, place: &Address, hint: Option<Address>) -> Option<Refusal> {
    if !known_maker(e, rules, place) {
        return Some(Refusal::UnknownMaker);
    }
    let pool = pool::Client::new(e, place);
    let config = pool.get_config();
    if config.oracle != rules.feed {
        return Some(Refusal::OtherPriceList);
    }
    let coins = pool.get_reserve_list();
    for asset in coins.iter() {
        let Some(allowed) = rules.coins.iter().find(|coin| coin.asset == asset) else {
            return Some(Refusal::StrangeCoin);
        };
        let coin = pool.get_reserve(&asset).config;
        let looser = coin.c_factor > allowed.c_factor || coin.l_factor > allowed.l_factor;
        let limits = &rules.limits;
        if looser
            || coin.max_util > limits.full
            || coin.r_three < limits.dear
            || config.bstop_rate > limits.cut
        {
            return Some(Refusal::LooserRules);
        }
    }
    if !tied_hands(e, rules, &pool.get_admin()) {
        return Some(Refusal::RulesCanChange);
    }
    // A change may still be waiting from before the boss's hands were tied. Blend makes every change
    // wait a week, but shows it to no contract. So the safe tries to finish the change itself, and the
    // answer "not yet" means that one is waiting. It tries every coin on the price list: a coin without
    // a price there cannot be borrowed against.
    let Some(listed) = listed(e, &rules.feed) else {
        return Some(Refusal::OtherPriceList);
    };
    for asset in coins.iter().chain(listed.iter()).chain(hint) {
        match pool.try_set_reserve(&asset) {
            Ok(_) => return Some(Refusal::RulesCanChange),
            Err(Ok(error)) if error.get_code() == NOT_YET => return Some(Refusal::RulesCanChange),
            _ => {}
        }
    }
    // `update_status` makes the pool look at its own insurance now, instead of telling us old news.
    match pool.try_update_status() {
        Ok(Ok(status)) if status <= OPEN => None,
        _ => Some(Refusal::ClosedOrUninsured),
    }
}

/// The coins on the price list. `None` if it cannot say, or if there are too many to check.
pub fn listed(e: &Env, feed: &Address) -> Option<Vec<Address>> {
    let Ok(Ok(all)) = FeedClient::new(e, feed).try_assets() else {
        return None;
    };
    if all.len() > MANY {
        return None;
    }
    let mut coins = Vec::new(e);
    for asset in all.iter() {
        if let Listed::Stellar(coin) = asset {
            coins.push_back(coin);
        }
    }
    Some(coins)
}

pub fn known_maker(e: &Env, rules: &Rules, place: &Address) -> bool {
    let makers = &rules.trusted.makers;
    makers.iter().any(|maker| factory::Client::new(e, &maker).is_pool(place))
}

fn tied_hands(e: &Env, rules: &Rules, boss: &Address) -> bool {
    let makers = &rules.trusted.boss_makers;
    rules.trusted.bosses.contains(boss)
        || makers.iter().any(|maker| BossMakerClient::new(e, &maker).is_boss(boss))
}

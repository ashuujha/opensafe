#![no_std]
//! A price list that its owner sets by hand. It speaks the language that Blend's pools read (SEP-40).
//! It stands in for a real price oracle in the tests and on testnet. Never use it with real money.
use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Symbol, Vec};

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contracttype]
enum Key {
    Owner,
    Assets,
    Price(Address),
}

#[contract]
pub struct PriceList;

#[contractimpl]
impl PriceList {
    pub fn __constructor(e: Env, owner: Address) {
        e.storage().instance().set(&Key::Owner, &owner);
    }

    /// A price in dollars with 7 decimals.
    pub fn set(e: Env, asset: Address, price: i128) {
        let owner: Address = e.storage().instance().get(&Key::Owner).unwrap();
        owner.require_auth();
        let mut assets = Self::assets(e.clone());
        let named = Asset::Stellar(asset.clone());
        if !assets.contains(&named) {
            assets.push_back(named);
            e.storage().instance().set(&Key::Assets, &assets);
        }
        e.storage().persistent().set(&Key::Price(asset), &price);
    }

    /// Everything that has a price here.
    pub fn assets(e: Env) -> Vec<Asset> {
        e.storage().instance().get(&Key::Assets).unwrap_or(Vec::new(&e))
    }

    pub fn decimals(_e: Env) -> u32 {
        7
    }

    pub fn lastprice(e: Env, asset: Asset) -> Option<PriceData> {
        let Asset::Stellar(asset) = asset else {
            return None;
        };
        let price: Option<i128> = e.storage().persistent().get(&Key::Price(asset));
        price.map(|price| PriceData { price, timestamp: e.ledger().timestamp() })
    }
}

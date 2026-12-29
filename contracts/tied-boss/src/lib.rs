#![no_std]
//! A pool boss with tied hands. It can open and close its pool, and nothing else: there is no way to
//! add a coin, to change a rule, or to hand the pool to anybody. Blend's own Fixed v2.1 pool has a
//! boss like this on Stellar's main network.
use soroban_sdk::{contract, contractclient, contractimpl, contracttype, Address, Env};

#[contractclient(name = "PoolClient")]
pub trait Pool {
    fn accept_admin(e: Env);
    fn set_status(e: Env, pool_status: u32);
}

#[contracttype]
enum Key {
    Owner,
    Pool,
}

#[contract]
pub struct TiedBoss;

#[contractimpl]
impl TiedBoss {
    pub fn __constructor(e: Env, owner: Address, pool: Address) {
        e.storage().instance().set(&Key::Owner, &owner);
        e.storage().instance().set(&Key::Pool, &pool);
    }

    /// Accept the pool, once its old boss has offered it. From then on nobody can change its rules.
    pub fn take(e: Env) {
        Self::pool(&e).accept_admin();
    }

    pub fn set_status(e: Env, status: u32) {
        let owner: Address = e.storage().instance().get(&Key::Owner).unwrap();
        owner.require_auth();
        Self::pool(&e).set_status(&status);
    }
}

impl TiedBoss {
    fn pool(e: &Env) -> PoolClient<'_> {
        PoolClient::new(e, &e.storage().instance().get(&Key::Pool).unwrap())
    }
}

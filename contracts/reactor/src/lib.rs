#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, BytesN, Env,
};

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    TokenIn,
    TokenOut,
    Nonce(Address, BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum ReactorError {
    NotInitialized = 1,
    IntentExpired = 2,
    NonceConsumed = 3,
    SlippageExceeded = 4,
    InvalidAmount = 5,
    Unauthorized = 6,
    InvalidIntentHash = 7,
    AlreadyInitialized = 8,
}

#[contract]
pub struct IntentReactor;

#[contractimpl]
impl IntentReactor {
    /// Configure reactor with default token pair (admin only).
    pub fn init(env: Env, admin: Address, token_in: Address, token_out: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(env, ReactorError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::TokenIn, &token_in);
        env.storage().instance().set(&DataKey::TokenOut, &token_out);
    }

    /// Fill a signed swap intent. User auth via composable auth on token transfer.
    /// `intent_hash` is SHA-256 of canonical intent JSON (off-chain).
    pub fn fill(
        env: Env,
        user: Address,
        solver: Address,
        intent_hash: BytesN<32>,
        nonce: BytesN<32>,
        amount_in: i128,
        min_amount_out: i128,
        deadline_ledger: u32,
    ) -> i128 {
        user.require_auth();
        solver.require_auth();

        if amount_in <= 0 || min_amount_out <= 0 {
            panic_with_error!(env, ReactorError::InvalidAmount);
        }

        let ledger = env.ledger().sequence();
        if ledger > deadline_ledger {
            panic_with_error!(env, ReactorError::IntentExpired);
        }

        let nonce_key = DataKey::Nonce(user.clone(), nonce);
        if env.storage().persistent().has(&nonce_key) {
            panic_with_error!(env, ReactorError::NonceConsumed);
        }

        let token_in: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenIn)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::NotInitialized));
        let token_out: Address = env
            .storage()
            .instance()
            .get(&DataKey::TokenOut)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::NotInitialized));

        let token_in_client = token::Client::new(&env, &token_in);
        let token_out_client = token::Client::new(&env, &token_out);

        token_in_client.transfer(&user, &env.current_contract_address(), &amount_in);

        // Solver provides output liquidity (inventory or pre-swap)
        let solver_balance = token_out_client.balance(&solver);
        if solver_balance < min_amount_out {
            panic_with_error!(env, ReactorError::SlippageExceeded);
        }

        let amount_out = min_amount_out;
        token_out_client.transfer(&solver, &user, &amount_out);

        env.storage().persistent().set(&nonce_key, &intent_hash);
        env.storage().persistent().extend_ttl(
            &nonce_key,
            100_000,
            200_000,
        );

        amount_out
    }

    /// Check whether a nonce has been consumed for a user.
    pub fn is_nonce_used(env: Env, user: Address, nonce: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::Nonce(user, nonce))
    }

    pub fn get_admin(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::NotInitialized))
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Address, BytesN, Env};

    #[test]
    fn fill_consumes_nonce() {
        let env = Env::default();
        env.mock_all_auths();

        let admin = Address::generate(&env);
        let user = Address::generate(&env);
        let solver = Address::generate(&env);

        let contract_id = env.register(IntentReactor, ());
        let client = IntentReactorClient::new(&env, &contract_id);

        let token_in = env
            .register_stellar_asset_contract_v2(admin.clone())
            .address();
        let token_out = env
            .register_stellar_asset_contract_v2(admin.clone())
            .address();

        client.init(&admin, &token_in, &token_out);

        let token_in_client = token::Client::new(&env, &token_in);
        let token_out_client = token::Client::new(&env, &token_out);
        token_in_client.mint(&user, &1_000_000_i128);
        token_out_client.mint(&solver, &500_000_i128);

        let nonce = BytesN::from_array(&env, &[1u8; 32]);
        let hash = BytesN::from_array(&env, &[2u8; 32]);

        let out = client.fill(
            &user,
            &solver,
            &hash,
            &nonce,
            &100_000_i128,
            &90_000_i128,
            &env.ledger().sequence() + 100,
        );
        assert_eq!(out, 90_000);
        assert!(client.is_nonce_used(&user, &nonce));
    }
}

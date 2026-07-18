#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, BytesN, Env,
};

/// 50 XLM in stroops (7 decimals).
pub const EMERGENCY_RESERVE_AMOUNT: i128 = 500_000_000;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    TokenIn,
    TokenOut,
    Nonce(Address, BytesN<32>),
    EmergencyBeneficiary,
    EmergencyToken,
    EmergencyRedeemed,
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
    EmergencyNotConfigured = 9,
    EmergencyAlreadyRedeemed = 10,
    InsufficientReserve = 11,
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

    /// Configure a one-time 50 XLM emergency reserve redeemable only by `beneficiary`.
    /// Fund the contract with at least 50 XLM (SAC) before redemption.
    pub fn configure_emergency_reserve(env: Env, admin: Address, beneficiary: Address, token: Address) {
        admin.require_auth();
        let stored_admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::NotInitialized));
        if admin != stored_admin {
            panic_with_error!(env, ReactorError::Unauthorized);
        }

        env.storage()
            .instance()
            .set(&DataKey::EmergencyBeneficiary, &beneficiary);
        env.storage().instance().set(&DataKey::EmergencyToken, &token);
        env.storage()
            .instance()
            .set(&DataKey::EmergencyRedeemed, &false);
    }

    /// Redeem the full 50 XLM emergency reserve. Callable only by the configured beneficiary.
    pub fn redeem_emergency_reserve(env: Env, beneficiary: Address) -> i128 {
        beneficiary.require_auth();

        let configured: Address = env
            .storage()
            .instance()
            .get(&DataKey::EmergencyBeneficiary)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::EmergencyNotConfigured));
        if beneficiary != configured {
            panic_with_error!(env, ReactorError::Unauthorized);
        }

        let redeemed: bool = env
            .storage()
            .instance()
            .get(&DataKey::EmergencyRedeemed)
            .unwrap_or(false);
        if redeemed {
            panic_with_error!(env, ReactorError::EmergencyAlreadyRedeemed);
        }

        let token: Address = env
            .storage()
            .instance()
            .get(&DataKey::EmergencyToken)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::EmergencyNotConfigured));
        let token_client = token::Client::new(&env, &token);
        let contract = env.current_contract_address();
        let balance = token_client.balance(&contract);
        if balance < EMERGENCY_RESERVE_AMOUNT {
            panic_with_error!(env, ReactorError::InsufficientReserve);
        }

        token_client.transfer(&contract, &beneficiary, &EMERGENCY_RESERVE_AMOUNT);
        env.storage()
            .instance()
            .set(&DataKey::EmergencyRedeemed, &true);

        EMERGENCY_RESERVE_AMOUNT
    }

    pub fn get_emergency_beneficiary(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::EmergencyBeneficiary)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::EmergencyNotConfigured))
    }

    pub fn get_emergency_token(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::EmergencyToken)
            .unwrap_or_else(|| panic_with_error!(env, ReactorError::EmergencyNotConfigured))
    }

    pub fn get_emergency_reserve_amount(_env: Env) -> i128 {
        EMERGENCY_RESERVE_AMOUNT
    }

    pub fn is_emergency_redeemed(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::EmergencyRedeemed)
            .unwrap_or(false)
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

    #[test]
    fn emergency_reserve_redeemable_once_by_beneficiary() {
        let env = Env::default();
        env.mock_all_auths();

        let admin = Address::generate(&env);
        let beneficiary = Address::generate(&env);
        let other = Address::generate(&env);

        let contract_id = env.register(IntentReactor, ());
        let client = IntentReactorClient::new(&env, &contract_id);

        let token_in = env
            .register_stellar_asset_contract_v2(admin.clone())
            .address();
        let token_out = env
            .register_stellar_asset_contract_v2(admin.clone())
            .address();

        client.init(&admin, &token_in, &token_out);
        client.configure_emergency_reserve(&admin, &beneficiary, &token_in);

        let token_client = token::Client::new(&env, &token_in);
        token_client.mint(&contract_id, &EMERGENCY_RESERVE_AMOUNT);

        assert_eq!(client.get_emergency_reserve_amount(), EMERGENCY_RESERVE_AMOUNT);
        assert!(!client.is_emergency_redeemed());

        let redeemed = client.redeem_emergency_reserve(&beneficiary);
        assert_eq!(redeemed, EMERGENCY_RESERVE_AMOUNT);
        assert_eq!(
            token_client.balance(&beneficiary),
            EMERGENCY_RESERVE_AMOUNT
        );
        assert!(client.is_emergency_redeemed());

        let result = client.try_redeem_emergency_reserve(&other);
        assert_eq!(result, Err(Ok(ReactorError::Unauthorized)));
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title OriEip712Verifier
 * @notice Trustless on-chain EIP-712 ECDSA verifier for ORI Sovereign Attestations.
 *         Drop-in module for:
 *           - Ethereum L1 & Base Gnosis Safe Guards (OriSafeGuard)
 *           - EigenLayer AVS / Obol / SSV operator hooks
 *           - Ritual Infernet on-chain callbacks
 *           - CoW Swap / UniswapX / Across solver settlement gates
 *
 *         Pair with ORI's off-chain NIST FIPS 204 ML-DSA-65 receipts for
 *         dual-layer post-quantum + low-gas EVM settlement security.
 */
contract OriEip712Verifier {
    bytes32 public constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    bytes32 public constant ATTESTATION_TYPEHASH =
        keccak256("Attestation(bytes32 digest,uint8 verdictCode,uint64 issuedAt,uint64 expiresAt,address target)");

    bytes32 private constant NAME_HASH = keccak256("ORI Sovereign Attestation");
    bytes32 private constant VERSION_HASH = keccak256("1");

    // EIP-2 low-s upper bound to prevent signature malleability
    uint256 private constant SECP256K1_HALF_N =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    uint8 public constant VERDICT_ALLOW = 1;
    uint8 public constant VERDICT_WARN = 2;
    uint8 public constant VERDICT_BLOCK = 3;

    address public immutable oriAttester;
    bytes32 public immutable DOMAIN_SEPARATOR;

    // Cross-chain replay protection: only Ethereum L1 (1) and Base Mainnet (8453) accepted
    uint256 public constant ETHEREUM_L1_CHAIN_ID = 1;
    uint256 public constant BASE_L2_CHAIN_ID = 8453;

    struct Attestation {
        bytes32 digest;
        uint8 verdictCode;
        uint64 issuedAt;
        uint64 expiresAt;
        address target;
    }

    error InvalidAttester();
    error UnsupportedCrossChainId(uint256 chainId);
    error AttestationExpired(uint64 expiresAt, uint256 currentTime);
    error VerdictNotAllowed(uint8 verdictCode);
    error InvalidSignatureLength();
    error MalleableSignature();
    error InvalidSignatureV();

    constructor(address _oriAttester) {
        if (_oriAttester == address(0)) revert InvalidAttester();
        oriAttester = _oriAttester;
        DOMAIN_SEPARATOR = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                NAME_HASH,
                VERSION_HASH,
                block.chainid,
                address(this)
            )
        );
    }

    function hashAttestation(Attestation calldata att) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                ATTESTATION_TYPEHASH,
                att.digest,
                att.verdictCode,
                att.issuedAt,
                att.expiresAt,
                att.target
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", DOMAIN_SEPARATOR, structHash));
    }

    function recoverSigner(Attestation calldata att, bytes calldata signature) public view returns (address) {
        if (signature.length != 65) revert InvalidSignatureLength();
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (uint256(s) > SECP256K1_HALF_N) revert MalleableSignature();
        if (v != 27 && v != 28) revert InvalidSignatureV();

        bytes32 digest = hashAttestation(att);
        return ecrecover(digest, v, r, s);
    }

    /// @notice Returns true if signed by `oriAttester`, unexpired, and verdictCode == VERDICT_ALLOW.
    function verifyAttestation(Attestation calldata att, bytes calldata signature) external view returns (bool) {
        if (block.timestamp > att.expiresAt) return false;
        if (att.verdictCode != VERDICT_ALLOW) return false;
        return recoverSigner(att, signature) == oriAttester;
    }

    /// @notice Reverts if attestation is invalid, expired, or not ALLOW. Ideal for Safe Guards & AVS hooks.
    function requireApprovedAttestation(Attestation calldata att, bytes calldata signature) external view {
        if (block.timestamp > att.expiresAt) revert AttestationExpired(att.expiresAt, block.timestamp);
        if (att.verdictCode != VERDICT_ALLOW) revert VerdictNotAllowed(att.verdictCode);
        if (recoverSigner(att, signature) != oriAttester) revert InvalidAttester();
    }

    /**
     * @notice Cross-chain L1 <-> Base L2 verification: allows an Ethereum L1 contract to verify an ORI
     *         attestation signed for Base Mainnet (8453) — or a Base contract to verify an L1 (1) attestation.
     *         Strictly restricted to Ethereum L1 (1) and Base Mainnet (8453) to prevent testnet replay attacks.
     */
    function verifyCrossChainAttestation(
        Attestation calldata att,
        uint256 sourceChainId,
        address sourceVerifyingContract,
        bytes calldata signature
    ) external view returns (bool) {
        if (sourceChainId != ETHEREUM_L1_CHAIN_ID && sourceChainId != BASE_L2_CHAIN_ID) {
            revert UnsupportedCrossChainId(sourceChainId);
        }
        if (block.timestamp > att.expiresAt) return false;
        if (att.verdictCode != VERDICT_ALLOW) return false;
        if (signature.length != 65) revert InvalidSignatureLength();

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (uint256(s) > SECP256K1_HALF_N) revert MalleableSignature();
        if (v != 27 && v != 28) revert InvalidSignatureV();

        bytes32 domainSep = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                NAME_HASH,
                VERSION_HASH,
                sourceChainId,
                sourceVerifyingContract
            )
        );
        bytes32 structHash = keccak256(
            abi.encode(
                ATTESTATION_TYPEHASH,
                att.digest,
                att.verdictCode,
                att.issuedAt,
                att.expiresAt,
                att.target
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSep, structHash));
        return ecrecover(digest, v, r, s) == oriAttester;
    }
}

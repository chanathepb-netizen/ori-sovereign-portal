// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title OriPassiveEthicalHook
 * @notice Open Plug-in Adapter for EVM Chains, Rollups, DeFi Vaults, Uniswap v4 Hooks,
 *         Safe Multisig Guards, and ERC-4337 Paymasters.
 *
 *         Architecture — "Open Plug / Closed Sovereign Brain":
 *           - This lightweight contract contains ZERO proprietary intent-scoring weights.
 *           - It enforces passive ethical passage by verifying a live attestation signed by
 *             ORI's Private Sovereign Core via #19 OriEip712Verifier (`VERDICT_ALLOW`, L(t) >= 0.70),
 *             blocks replay attacks via `consumedDigests`, and routes a capped passive protocol
 *             fee-share (`ethicalTributeBps`, default 2 bps = 0.02%, max 50 bps = 0.50%)
 *             directly to #18 OriAutoBuybackRouter.
 *
 *         Canonical Base Mainnet (Chain ID 8453) Anchors:
 *           - #18 OriAutoBuybackRouter: 0xfa73bbc991238dcfbb4796e4f170a97e32625dfd
 *           - #19 OriEip712Verifier:    0x59880421Bc35f2799a53C296A18C0E5d5a79D5eC
 */

interface IOriEip712Verifier19 {
    struct Attestation {
        bytes32 digest;
        uint8 verdictCode;
        uint64 issuedAt;
        uint64 expiresAt;
        address target;
    }

    function requireApprovedAttestation(Attestation calldata att, bytes calldata signature) external view;
    function requireApprovedCrossChainAttestation(
        Attestation calldata att,
        bytes calldata signature,
        uint256 sourceChainId,
        address sourceVerifierContract
    ) external view;
}

interface IERC20Minimal {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract OriPassiveEthicalHook {
    string public constant NAME = "ORI Passive Chain Ethical Hook & Fee-Share Adapter";
    string public constant VERSION = "1.0.0";

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MAX_TRIBUTE_BPS = 50; // Hard cap: 0.50%

    address public immutable owner;
    IOriEip712Verifier19 public immutable verifier19;
    address payable public immutable buybackRouter18;

    uint256 public ethicalTributeBps;
    mapping(bytes32 => bool) public consumedDigests;

    uint256 public totalPassagesVerified;
    uint256 public totalNativeTributeWei;
    mapping(address => uint256) public totalErc20Tribute;

    event EthicalPassageSettled(
        address indexed protocol,
        address indexed actor,
        bytes32 indexed digest,
        address feeAsset,
        uint256 tributeAmount
    );
    event EthicalTributeBpsUpdated(uint256 oldBps, uint256 newBps);

    error ZeroAddress();
    error NotOwner();
    error TributeCapExceeded(uint256 bps);
    error DigestAlreadyConsumed(bytes32 digest);
    error InsufficientNativeTribute(uint256 required, uint256 provided);
    error NativeTransferFailed();
    error Erc20TransferFailed();
    error TargetMismatch(address expected, address got);

    constructor(
        address _verifier19,
        address payable _buybackRouter18,
        uint256 _initialTributeBps
    ) {
        if (_verifier19 == address(0) || _buybackRouter18 == address(0)) revert ZeroAddress();
        if (_initialTributeBps > MAX_TRIBUTE_BPS) revert TributeCapExceeded(_initialTributeBps);

        owner = msg.sender;
        verifier19 = IOriEip712Verifier19(_verifier19);
        buybackRouter18 = _buybackRouter18;
        ethicalTributeBps = _initialTributeBps;
    }

    function setEthicalTributeBps(uint256 newBps) external {
        if (msg.sender != owner) revert NotOwner();
        if (newBps > MAX_TRIBUTE_BPS) revert TributeCapExceeded(newBps);
        emit EthicalTributeBpsUpdated(ethicalTributeBps, newBps);
        ethicalTributeBps = newBps;
    }

    function quoteTribute(uint256 volumeAmount) public view returns (uint256) {
        return (volumeAmount * ethicalTributeBps) / BPS_DENOMINATOR;
    }

    /**
     * @notice Passive ETH fee-share ethical gate for DeFi vaults, solvers, and rollup hooks.
     *         Verifies #19 ALLOW attestation (L(t) >= 0.70), consumes digest, and forwards
     *         passive tribute directly to #18 OriAutoBuybackRouter.
     */
    function verifyEthicalPassageAndTributeNative(
        IOriEip712Verifier19.Attestation calldata att,
        bytes calldata signature,
        uint256 protectedVolumeWei
    ) external payable returns (uint256 tributePaid) {
        if (consumedDigests[att.digest]) revert DigestAlreadyConsumed(att.digest);
        if (att.target != address(0) && att.target != msg.sender) {
            revert TargetMismatch(att.target, msg.sender);
        }

        verifier19.requireApprovedAttestation(att, signature);
        consumedDigests[att.digest] = true;

        tributePaid = quoteTribute(protectedVolumeWei);
        if (msg.value < tributePaid) revert InsufficientNativeTribute(tributePaid, msg.value);

        totalPassagesVerified++;
        if (tributePaid > 0) {
            totalNativeTributeWei += tributePaid;
            (bool ok, ) = buybackRouter18.call{value: tributePaid}("");
            if (!ok) revert NativeTransferFailed();
        }

        // Refund any excess native ETH sent above the exact tribute
        uint256 excess = msg.value - tributePaid;
        if (excess > 0) {
            (bool refunded, ) = payable(msg.sender).call{value: excess}("");
            if (!refunded) revert NativeTransferFailed();
        }

        emit EthicalPassageSettled(msg.sender, tx.origin, att.digest, address(0), tributePaid);
    }

    /**
     * @notice Passive ERC-20 (e.g. Base USDC) fee-share ethical gate.
     *         Caller approves `tributePaid` to this adapter; funds route atomically to #18.
     */
    function verifyEthicalPassageAndTributeErc20(
        IOriEip712Verifier19.Attestation calldata att,
        bytes calldata signature,
        address feeToken,
        uint256 protectedVolumeAmount
    ) external returns (uint256 tributePaid) {
        if (feeToken == address(0)) revert ZeroAddress();
        if (consumedDigests[att.digest]) revert DigestAlreadyConsumed(att.digest);
        if (att.target != address(0) && att.target != msg.sender) {
            revert TargetMismatch(att.target, msg.sender);
        }

        verifier19.requireApprovedAttestation(att, signature);
        consumedDigests[att.digest] = true;

        tributePaid = quoteTribute(protectedVolumeAmount);
        totalPassagesVerified++;

        if (tributePaid > 0) {
            bool ok = IERC20Minimal(feeToken).transferFrom(msg.sender, buybackRouter18, tributePaid);
            if (!ok) revert Erc20TransferFailed();
            totalErc20Tribute[feeToken] += tributePaid;
        }

        emit EthicalPassageSettled(msg.sender, tx.origin, att.digest, feeToken, tributePaid);
    }

    /**
     * @notice Cross-chain L1 <-> Base L2 variant: verifies an ORI attestation signed for Base (8453)
     *         from Ethereum L1 (1), or vice versa, preventing testnet replay attacks.
     */
    function verifyCrossChainEthicalPassageNative(
        IOriEip712Verifier19.Attestation calldata att,
        bytes calldata signature,
        uint256 sourceChainId,
        address sourceVerifierContract,
        uint256 protectedVolumeWei
    ) external payable returns (uint256 tributePaid) {
        if (consumedDigests[att.digest]) revert DigestAlreadyConsumed(att.digest);
        if (att.target != address(0) && att.target != msg.sender) {
            revert TargetMismatch(att.target, msg.sender);
        }

        verifier19.requireApprovedCrossChainAttestation(att, signature, sourceChainId, sourceVerifierContract);
        consumedDigests[att.digest] = true;

        tributePaid = quoteTribute(protectedVolumeWei);
        if (msg.value < tributePaid) revert InsufficientNativeTribute(tributePaid, msg.value);

        totalPassagesVerified++;
        if (tributePaid > 0) {
            totalNativeTributeWei += tributePaid;
            (bool ok, ) = buybackRouter18.call{value: tributePaid}("");
            if (!ok) revert NativeTransferFailed();
        }

        uint256 excess = msg.value - tributePaid;
        if (excess > 0) {
            (bool refunded, ) = payable(msg.sender).call{value: excess}("");
            if (!refunded) revert NativeTransferFailed();
        }

        emit EthicalPassageSettled(msg.sender, tx.origin, att.digest, address(0), tributePaid);
    }
}

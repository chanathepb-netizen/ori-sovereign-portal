// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title OriMorphoEthicalLiquidator
 * @notice Minimal, zero-capital Morpho Blue Ethical Liquidator for Base Mainnet (Chain ID 8453).
 *
 *         Uses Morpho Blue's built-in 0%-fee `onMorphoLiquidate` flash callback:
 *           1. Calls `MORPHO.liquidate(marketParams, borrower, seizedAssets, 0, callbackData)`
 *           2. Morpho transfers seized collateral to this contract FIRST, then calls `onMorphoLiquidate`
 *           3. Callback swaps collateral -> loanToken via a WHITELISTED DEX aggregator (Odos / 0x / KyberSwap)
 *           4. Approves `repaidAssets` back to Morpho Blue
 *           5. Enforces `profit >= minProfit` (atomic revert if unprofitable) and routes 100% of net profit
 *              directly to `#18 OriAutoBuybackRouter` (0xfa73bbc991238dcfbb4796e4f170a97e32625dfd).
 *
 *         Security invariants:
 *           - `onlyOwner` entry gate + `onlyMorpho` callback gate + reentrancy guard
 *           - Strict aggregator router whitelist (never calls arbitrary unverified targets)
 *           - Zero principal required; atomic revert guarantees zero capital loss on bad quotes
 */

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 value) external returns (bool);
    function transfer(address to, uint256 value) external returns (bool);
}

struct MarketParams {
    address loanToken;
    address collateralToken;
    address oracle;
    address irm;
    uint256 lltv;
}

interface IMorphoBlue {
    function liquidate(
        MarketParams memory marketParams,
        address borrower,
        uint256 seizedAssets,
        uint256 repaidShares,
        bytes memory data
    ) external returns (uint256, uint256);
}

contract OriMorphoEthicalLiquidator {
    // Base Mainnet Morpho Blue Singleton
    address public constant MORPHO = 0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb;
    // #18 OriAutoBuybackRouter on Base Mainnet
    address public constant BUYBACK_ROUTER = 0xfa73bbc991238dcfbb4796e4f170a97e32625dfd;

    address public owner;
    bool private locked;
    mapping(address => bool) public whitelistedAggregators;

    struct CallbackData {
        address loanToken;
        address collateralToken;
        address aggregator;
        bytes swapCalldata;
        uint256 minProfit;
    }

    event LiquidationSettled(
        address indexed borrower,
        address indexed loanToken,
        uint256 repaidAssets,
        uint256 netProfitToRouter
    );
    event AggregatorUpdated(address indexed aggregator, bool allowed);

    error OnlyOwner();
    error OnlyMorpho();
    error ReentrantCall();
    error AggregatorNotWhitelisted(address aggregator);
    error SwapFailed();
    error InsufficientProfit(uint256 actual, uint256 required);

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    modifier nonReentrant() {
        if (locked) revert ReentrantCall();
        locked = true;
        _;
        locked = false;
    }

    constructor(address[] memory initialAggregators) {
        owner = msg.sender;
        for (uint256 i = 0; i < initialAggregators.length; i++) {
            whitelistedAggregators[initialAggregators[i]] = true;
            emit AggregatorUpdated(initialAggregators[i], true);
        }
    }

    function setAggregator(address aggregator, bool allowed) external onlyOwner {
        whitelistedAggregators[aggregator] = allowed;
        emit AggregatorUpdated(aggregator, allowed);
    }

    /**
     * @notice Trigger an ethical liquidation on Morpho Blue.
     *         Simulate via `eth_call` first on Cloudflare Worker to guarantee `netProfit > gasCost * 3`.
     */
    function executeLiquidation(
        MarketParams calldata marketParams,
        address borrower,
        uint256 seizedAssets,
        address aggregator,
        bytes calldata swapCalldata,
        uint256 minProfit
    ) external onlyOwner nonReentrant returns (uint256 seized, uint256 repaid) {
        if (!whitelistedAggregators[aggregator]) revert AggregatorNotWhitelisted(aggregator);

        bytes memory cbData = abi.encode(
            CallbackData({
                loanToken: marketParams.loanToken,
                collateralToken: marketParams.collateralToken,
                aggregator: aggregator,
                swapCalldata: swapCalldata,
                minProfit: minProfit
            })
        );

        (seized, repaid) = IMorphoBlue(MORPHO).liquidate(marketParams, borrower, seizedAssets, 0, cbData);

        uint256 profit = IERC20(marketParams.loanToken).balanceOf(address(this));
        if (profit < minProfit) revert InsufficientProfit(profit, minProfit);

        if (profit > 0) {
            require(IERC20(marketParams.loanToken).transfer(BUYBACK_ROUTER, profit), "Router transfer failed");
        }
        emit LiquidationSettled(borrower, marketParams.loanToken, repaid, profit);
    }

    /**
     * @notice Morpho Blue flash callback — receives seized collateral first, swaps to loanToken,
     *         and approves `repaidAssets` back to Morpho Blue in the same atomic transaction.
     */
    function onMorphoLiquidate(uint256 repaidAssets, bytes calldata data) external {
        if (msg.sender != MORPHO) revert OnlyMorpho();
        CallbackData memory cb = abi.decode(data, (CallbackData));
        if (!whitelistedAggregators[cb.aggregator]) revert AggregatorNotWhitelisted(cb.aggregator);

        uint256 collateralBal = IERC20(cb.collateralToken).balanceOf(address(this));
        IERC20(cb.collateralToken).approve(cb.aggregator, 0);
        IERC20(cb.collateralToken).approve(cb.aggregator, collateralBal);

        (bool ok, ) = cb.aggregator.call(cb.swapCalldata);
        if (!ok) revert SwapFailed();

        // Clear residual allowance & approve exact repayment to Morpho Blue
        IERC20(cb.collateralToken).approve(cb.aggregator, 0);
        IERC20(cb.loanToken).approve(MORPHO, 0);
        IERC20(cb.loanToken).approve(MORPHO, repaidAssets);
    }
}

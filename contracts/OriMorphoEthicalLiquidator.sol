// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title OriMorphoEthicalLiquidator
 * @notice Minimal, zero-capital Multi-Chain Morpho Blue Ethical Liquidator
 *         for BOTH Ethereum L1 (Chain ID 1) and Base Mainnet (Chain ID 8453).
 *
 *         Morpho Blue Singleton (0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb) is identical
 *         on Ethereum L1 and Base Mainnet. Uses Morpho's built-in 0%-fee `onMorphoLiquidate`
 *         flash callback:
 *           1. Calls `MORPHO.liquidate(marketParams, borrower, seizedAssets, 0, callbackData)`
 *           2. Morpho transfers seized collateral FIRST, then calls `onMorphoLiquidate`
 *           3. Callback swaps collateral -> loanToken via a WHITELISTED DEX aggregator (Odos / 0x / KyberSwap)
 *           4. Approves `repaidAssets` back to Morpho Blue
 *           5. Enforces `profit >= minProfit` (atomic revert if unprofitable) and routes 100% of net profit
 *              to `profitReceiver` (`#18 OriAutoBuybackRouter` on Base, or L1 Sovereign Treasury/Bridge on Ethereum L1).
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
    // Morpho Blue Singleton (identical on Ethereum L1 & Base Mainnet)
    address public constant MORPHO = 0xBBBBBbbBBb9cC5e90e3b3Af64bdAF62C37EEFFCb;
    // Immutable profit sink: #18 OriAutoBuybackRouter on Base, or L1 Treasury/Bridge on Ethereum L1
    address public immutable profitReceiver;

    address public owner;
    address public keeper;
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
    event KeeperUpdated(address indexed oldKeeper, address indexed newKeeper);

    error OnlyOwner();
    error OnlyOwnerOrKeeper();
    error OnlyMorpho();
    error ReentrantCall();
    error AggregatorNotWhitelisted(address aggregator);
    error SwapFailed();
    error InsufficientProfit(uint256 actual, uint256 required);
    error InvalidProfitReceiver();

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    modifier onlyOwnerOrKeeper() {
        if (msg.sender != owner && (keeper == address(0) || msg.sender != keeper)) {
            revert OnlyOwnerOrKeeper();
        }
        _;
    }

    modifier nonReentrant() {
        if (locked) revert ReentrantCall();
        locked = true;
        _;
        locked = false;
    }

    constructor(address _profitReceiver, address _initialKeeper, address[] memory initialAggregators) {
        if (_profitReceiver == address(0)) revert InvalidProfitReceiver();
        owner = msg.sender;
        keeper = _initialKeeper;
        profitReceiver = _profitReceiver;
        emit KeeperUpdated(address(0), _initialKeeper);
        for (uint256 i = 0; i < initialAggregators.length; i++) {
            whitelistedAggregators[initialAggregators[i]] = true;
            emit AggregatorUpdated(initialAggregators[i], true);
        }
    }

    function setKeeper(address _newKeeper) external onlyOwner {
        emit KeeperUpdated(keeper, _newKeeper);
        keeper = _newKeeper;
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
    ) external onlyOwnerOrKeeper nonReentrant returns (uint256 seized, uint256 repaid) {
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
            require(IERC20(marketParams.loanToken).transfer(profitReceiver, profit), "Profit transfer failed");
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

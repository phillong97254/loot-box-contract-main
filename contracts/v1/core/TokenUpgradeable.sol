// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title TokenUpgradeable
 * @dev Upgradeable implementation of the token with advanced features for Transparent Proxy
 */
contract TokenUpgradeable is
    Initializable,
    ERC20Upgradeable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable
{
    uint256 public buyFee;
    uint256 public sellFee;
    uint256 public feeEndTime;
    uint256 public constant FEE_DENOMINATOR = 100;
    uint256 public maxSupply;

    mapping(address => bool) public isExcludedFromFees;
    mapping(address => bool) public pairs;
    mapping(address => bool) public minters;

    modifier onlyMinter() {
        require(minters[msg.sender], "Not a minter");
        _;
    }

    event SetBuyFee(uint256 buyFee);
    event SetSellFee(uint256 sellFee);
    event SetFeeEndTime(uint256 feeEndTime);
    event SetMinter(address minter, bool isMinter);
    event SetPair(address pair, bool isPair);
    event SetExcludeFromFee(address account, bool status);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev Initialize the contract - replaces constructor for upgradeable contracts
     * @param name Token name
     * @param symbol Token symbol
     * @param _buyFee Buy fee percentage
     * @param _sellFee Sell fee percentage
     * @param _feeEndTime Fee end timestamp
     * @param _maxSupply Maximum token supply
     * @param _initialSupply Initial token supply
     * @param _owner Contract owner
     */
    function initialize(
        string memory name,
        string memory symbol,
        uint256 _buyFee,
        uint256 _sellFee,
        uint256 _feeEndTime,
        uint256 _maxSupply,
        uint256 _initialSupply,
        address _owner
    ) public initializer {
        require(
            _initialSupply <= _maxSupply,
            "Initial supply exceeds max supply"
        );
        require(_owner != address(0), "Owner cannot be zero address");

        __ERC20_init(name, symbol);
        __Ownable_init(_owner);
        __ReentrancyGuard_init();

        // Set initial values
        buyFee = _buyFee;
        sellFee = _sellFee;
        feeEndTime = _feeEndTime;
        maxSupply = _maxSupply;

        // Set initial permissions
        isExcludedFromFees[_owner] = true;
        minters[_owner] = true;

        // Mint initial supply if specified
        if (_initialSupply > 0) {
            _mint(_owner, _initialSupply);
        }
    }

    /**
     * @dev Set buy fee percentage
     * @param _buyFee New buy fee (max 20%)
     */
    function setBuyFee(uint256 _buyFee) external onlyOwner {
        require(_buyFee <= 20, "Buy fee must be less than or equal to 20%");
        buyFee = _buyFee;
        emit SetBuyFee(_buyFee);
    }

    /**
     * @dev Set sell fee percentage
     * @param _sellFee New sell fee (max 20%)
     */
    function setSellFee(uint256 _sellFee) external onlyOwner {
        require(_sellFee <= 20, "Sell fee must be less than or equal to 20%");
        sellFee = _sellFee;
        emit SetSellFee(_sellFee);
    }

    /**
     * @dev Set minter status for address
     * @param minter Address to set minter status
     * @param isMinter Whether address should be minter
     */
    function setMinter(address minter, bool isMinter) external onlyOwner {
        require(minter != address(0), "Minter cannot be zero address");
        minters[minter] = isMinter;
        emit SetMinter(minter, isMinter);
    }

    /**
     * @dev Set pair status for address (DEX pairs)
     * @param pair Address to set pair status
     * @param isPair Whether address should be considered a pair
     */
    function setPair(address pair, bool isPair) external onlyOwner {
        require(pair != address(0), "Pair cannot be zero address");
        pairs[pair] = isPair;
        emit SetPair(pair, isPair);
    }

    /**
     * @dev Set fee end time
     * @param _feeEndTime New fee end timestamp
     */
    function setFeeEndTime(uint256 _feeEndTime) external onlyOwner {
        feeEndTime = _feeEndTime;
        emit SetFeeEndTime(_feeEndTime);
    }

    /**
     * @dev Set fee exclusion status for address
     * @param account Address to set exclusion status
     * @param excluded Whether address should be excluded from fees
     */
    function setExcludeFromFee(
        address account,
        bool excluded
    ) external onlyOwner {
        require(account != address(0), "Account cannot be zero address");
        isExcludedFromFees[account] = excluded;
        emit SetExcludeFromFee(account, excluded);
    }

    /**
     * @dev Mint new tokens (only by minters)
     * @param to Address to mint tokens to
     * @param amount Amount of tokens to mint
     */
    function mint(address to, uint256 amount) external onlyMinter nonReentrant {
        require(to != address(0), "Cannot mint to zero address");
        require(amount > 0, "Amount must be greater than 0");
        require(totalSupply() + amount <= maxSupply, "Exceeds max supply");
        _mint(to, amount);
    }

    /**
     * @dev Get contract version
     */
    function getVersion() external pure virtual returns (string memory) {
        return "v1.0.0";
    }

    /**
     * @dev Override _update to implement fee logic
     */
    function _update(
        address from,
        address to,
        uint256 amount
    ) internal virtual override {
        uint256 fee = 0;

        // Apply fees only if current time is before fee end time
        if (block.timestamp < feeEndTime) {
            // Skip fees if either sender or receiver is excluded
            if (!isExcludedFromFees[from] && !isExcludedFromFees[to]) {
                // Buy transaction (from DEX pair)
                if (pairs[from]) {
                    fee = (amount * buyFee) / FEE_DENOMINATOR;
                }
                // Sell transaction (to DEX pair)
                else if (pairs[to]) {
                    fee = (amount * sellFee) / FEE_DENOMINATOR;
                }
            }
        }

        // Transfer fee to contract if applicable
        if (fee > 0) {
            super._update(from, address(this), fee);
            amount -= fee;
        }

        // Transfer remaining amount
        super._update(from, to, amount);
    }

    /**
     * @dev Withdraw collected fees (only owner)
     * @param to Address to withdraw fees to
     */
    function withdrawFees(address to) external onlyOwner nonReentrant {
        require(to != address(0), "Cannot withdraw to zero address");
        uint256 contractBalance = balanceOf(address(this));
        require(contractBalance > 0, "No fees to withdraw");

        _transfer(address(this), to, contractBalance);
    }

    /**
     * @dev Emergency function to rescue stuck tokens (only owner)
     * @param token Token address to rescue
     * @param to Address to send rescued tokens
     * @param amount Amount to rescue
     */
    function rescueToken(
        address token,
        address to,
        uint256 amount
    ) external onlyOwner nonReentrant {
        require(to != address(0), "Cannot rescue to zero address");
        require(token != address(this), "Cannot rescue own token");

        IERC20(token).transfer(to, amount);
    }
}

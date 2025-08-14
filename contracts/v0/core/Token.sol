// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Token
 * @dev Implementation of the token with advanced features
 */
contract Token is ERC20, Ownable {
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

    constructor(
        string memory name,
        string memory symbol,
        uint256 _buyFee,
        uint256 _sellFee,
        uint256 _feeEndTime,
        uint256 _maxSupply,
        uint256 _initialSupply
    ) ERC20(name, symbol) Ownable(msg.sender) {
        require(
            _initialSupply <= _maxSupply,
            "Initial supply exceeds max supply"
        );
        isExcludedFromFees[msg.sender] = true;
        buyFee = _buyFee;
        sellFee = _sellFee;
        feeEndTime = _feeEndTime;
        maxSupply = _maxSupply;
        minters[msg.sender] = true;
        if (_initialSupply > 0) {
            _mint(msg.sender, _initialSupply);
        }
    }

    function setBuyFee(uint256 _buyFee) external onlyOwner {
        require(_buyFee <= 20, "Buy fee must be less than or equal to 20%");
        buyFee = _buyFee;
        emit SetBuyFee(_buyFee);
    }

    function setMinter(address minter, bool isMinter) external onlyOwner {
        minters[minter] = isMinter;
        emit SetMinter(minter, isMinter);
    }

    function setPair(address pair, bool isPair) external onlyOwner {
        pairs[pair] = isPair;
        emit SetPair(pair, isPair);
    }

    function setFeeEndTime(uint256 _feeEndTime) external onlyOwner {
        feeEndTime = _feeEndTime;
        emit SetFeeEndTime(_feeEndTime);
    }

    function setExcludeFromFee(
        address account,
        bool excluded
    ) external onlyOwner {
        isExcludedFromFees[account] = excluded;
        emit SetExcludeFromFee(account, excluded);
    }

    function mint(address to, uint256 amount) external onlyMinter {
        require(totalSupply() + amount <= maxSupply, "Exceeds max supply");
        _mint(to, amount);
    }

    function _update(
        address from,
        address to,
        uint256 amount
    ) internal override {
        uint256 fee = 0;
        if (block.timestamp < feeEndTime) {
            if (!isExcludedFromFees[from] && !isExcludedFromFees[to]) {
                if (pairs[from]) {
                    fee = (amount * buyFee) / FEE_DENOMINATOR;
                } else if (pairs[to]) {
                    fee = (amount * sellFee) / FEE_DENOMINATOR;
                }
            }
        }
        if (fee > 0) {
            super._update(from, address(this), fee);
            amount -= fee;
        }
        super._update(from, to, amount);
    }
}

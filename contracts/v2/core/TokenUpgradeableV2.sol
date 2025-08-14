// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "../../v1/core/TokenUpgradeable.sol";

/**
 * @title TokenUpgradeableV2
 * @dev Upgraded version of TokenUpgradeable with additional features
 */
contract TokenUpgradeableV2 is TokenUpgradeable {
    // New state variables for V2
    uint256 public maxTransactionAmount;
    uint256 public cooldownTime;
    mapping(address => uint256) public lastTransactionTime;
    mapping(address => bool) public isBlacklisted;

    // New events for V2
    event MaxTransactionAmountUpdated(uint256 oldAmount, uint256 newAmount);
    event CooldownTimeUpdated(uint256 oldTime, uint256 newTime);
    event UserBlacklisted(address user, bool status);
    event CooldownViolation(address user, uint256 remainingTime);

    /**
     * @dev Initialize V2 features (only called once during upgrade)
     */
    function initializeV2(
        uint256 _maxTransactionAmount,
        uint256 _cooldownTime
    ) external reinitializer(2) {
        maxTransactionAmount = _maxTransactionAmount;
        cooldownTime = _cooldownTime;
    }

    /**
     * @dev Set maximum transaction amount
     * @param _maxTransactionAmount New maximum transaction amount (0 = no limit)
     */
    function setMaxTransactionAmount(
        uint256 _maxTransactionAmount
    ) external onlyOwner {
        uint256 oldAmount = maxTransactionAmount;
        maxTransactionAmount = _maxTransactionAmount;
        emit MaxTransactionAmountUpdated(oldAmount, _maxTransactionAmount);
    }

    /**
     * @dev Set cooldown time between transactions
     * @param _cooldownTime New cooldown time in seconds (0 = no cooldown)
     */
    function setCooldownTime(uint256 _cooldownTime) external onlyOwner {
        uint256 oldTime = cooldownTime;
        cooldownTime = _cooldownTime;
        emit CooldownTimeUpdated(oldTime, _cooldownTime);
    }

    /**
     * @dev Blacklist/unblacklist user
     * @param user User address
     * @param status Blacklist status
     */
    function setBlacklist(address user, bool status) external onlyOwner {
        require(user != address(0), "Cannot blacklist zero address");
        require(user != owner(), "Cannot blacklist owner");
        isBlacklisted[user] = status;
        emit UserBlacklisted(user, status);
    }

    /**
     * @dev Batch blacklist users
     * @param users Array of user addresses
     * @param status Blacklist status
     */
    function batchSetBlacklist(
        address[] calldata users,
        bool status
    ) external onlyOwner {
        for (uint256 i = 0; i < users.length; i++) {
            require(users[i] != address(0), "Cannot blacklist zero address");
            require(users[i] != owner(), "Cannot blacklist owner");
            isBlacklisted[users[i]] = status;
            emit UserBlacklisted(users[i], status);
        }
    }

    /**
     * @dev Check if user can transfer (cooldown and transaction limits)
     * @param user User address
     * @param amount Transaction amount
     */
    function canTransfer(
        address user,
        uint256 amount
    ) public view returns (bool, string memory) {
        // Check blacklist
        if (isBlacklisted[user]) {
            return (false, "User is blacklisted");
        }

        // Check transaction amount limit
        if (maxTransactionAmount > 0 && amount > maxTransactionAmount) {
            return (false, "Amount exceeds maximum transaction limit");
        }

        // Check cooldown
        if (cooldownTime > 0) {
            uint256 timeSinceLastTx = block.timestamp -
                lastTransactionTime[user];
            if (timeSinceLastTx < cooldownTime) {
                return (false, "Cooldown period not elapsed");
            }
        }

        return (true, "");
    }

    /**
     * @dev Get remaining cooldown time for user
     * @param user User address
     */
    function getRemainingCooldown(
        address user
    ) external view returns (uint256) {
        if (cooldownTime == 0) return 0;

        uint256 timeSinceLastTx = block.timestamp - lastTransactionTime[user];
        if (timeSinceLastTx >= cooldownTime) return 0;

        return cooldownTime - timeSinceLastTx;
    }

    /**
     * @dev Override version to return V2
     */
    function getVersion() external pure override returns (string memory) {
        return "v2.0.0";
    }

    /**
     * @dev Enhanced burn function for V2
     * @param amount Amount to burn
     */
    function burn(uint256 amount) external {
        require(amount > 0, "Amount must be greater than 0");
        require(
            balanceOf(msg.sender) >= amount,
            "Insufficient balance to burn"
        );
        _burn(msg.sender, amount);
    }

    /**
     * @dev Burn from address (with allowance)
     * @param from Address to burn from
     * @param amount Amount to burn
     */
    function burnFrom(address from, uint256 amount) external {
        require(amount > 0, "Amount must be greater than 0");

        uint256 currentAllowance = allowance(from, msg.sender);
        require(currentAllowance >= amount, "Burn amount exceeds allowance");

        _spendAllowance(from, msg.sender, amount);
        _burn(from, amount);
    }

    /**
     * @dev Override _update to add V2 validations
     */
    function _update(
        address from,
        address to,
        uint256 amount
    ) internal override {
        // Skip validations for minting/burning
        if (from != address(0) && to != address(0)) {
            // Check if sender can transfer
            (bool canSend, string memory reason) = canTransfer(from, amount);
            require(canSend, reason);

            // Update last transaction time for sender
            if (cooldownTime > 0) {
                lastTransactionTime[from] = block.timestamp;
            }

            // Emit cooldown violation if receiver also has cooldown
            if (cooldownTime > 0) {
                uint256 remainingCooldown = this.getRemainingCooldown(to);
                if (remainingCooldown > 0) {
                    emit CooldownViolation(to, remainingCooldown);
                }
            }
        }

        // Call parent _update function
        super._update(from, to, amount);
    }

    /**
     * @dev Emergency pause function for V2
     */
    bool public paused;

    event Paused();
    event Unpaused();

    modifier whenNotPaused() {
        require(!paused, "Contract is paused");
        _;
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused();
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused();
    }

    /**
     * @dev Override transfer functions to add pause functionality
     */
    function transfer(
        address to,
        uint256 amount
    ) public override whenNotPaused returns (bool) {
        return super.transfer(to, amount);
    }

    function transferFrom(
        address from,
        address to,
        uint256 amount
    ) public override whenNotPaused returns (bool) {
        return super.transferFrom(from, to, amount);
    }
}

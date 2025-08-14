// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "../../v1/core/StakingUpgradeable.sol";

/**
 * @title StakingUpgradeableV2
 * @dev Extension of StakingUpgradeable (v1) with additional view functions
 */
contract StakingUpgradeableV2 is StakingUpgradeable {
    /// @notice Trả về tokenId của NFT đang stake bởi user
    function getStakedNFT(address user) external view returns (uint256) {
        return nftStaked[user];
    }

    /// @notice Override version để biết contract là V2
    function getVersion() external pure override returns (string memory) {
        return "2.0.0";
    }
}

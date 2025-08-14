// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "../../v1/core/MarketplaceUpgradeable.sol";

contract MarketplaceUpgradeableV2 is MarketplaceUpgradeable {
    /**
     * @dev Get all active listings of a specific user
     * @param user Address of the user
     */
    function getListingsByUser(address user) external view returns (Listing[] memory) {
        uint256 total = 0;

        // Count valid listings
        for (uint256 i = 1; i < nextListingId; i++) {
            if (listings[i].active && listings[i].seller == user) {
                total++;
            }
        }

        Listing[] memory userListings = new Listing[](total);
        uint256 index = 0;

        // Collect listings
        for (uint256 i = 1; i < nextListingId; i++) {
            if (listings[i].active && listings[i].seller == user) {
                userListings[index++] = listings[i];
            }
        }

        return userListings;
    }

    /**
     * @dev Get all active listings from all users
     */
    function getAllActiveListings() external view returns (Listing[] memory) {
        uint256 total = 0;

        // Count active listings
        for (uint256 i = 1; i < nextListingId; i++) {
            if (listings[i].active) {
                total++;
            }
        }

        Listing[] memory activeListings = new Listing[](total);
        uint256 index = 0;

        // Collect active listings
        for (uint256 i = 1; i < nextListingId; i++) {
            if (listings[i].active) {
                activeListings[index++] = listings[i];
            }
        }

        return activeListings;
    }

    /**
     * @dev Override getVersion for V2
     */
    function getVersion() external pure override returns (string memory) {
        return "2.0.0";
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract RejectingContract {
    // This contract rejects all incoming ETH transfers
    receive() external payable {
        revert("Payment rejected");
    }

    fallback() external payable {
        revert("Payment rejected");
    }
}

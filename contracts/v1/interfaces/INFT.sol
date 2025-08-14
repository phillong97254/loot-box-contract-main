// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";

interface INFT is IERC721 {
    // Events
    event SetMinter(address minter, bool status, uint256 blockTime);
    event SetMaxLevel(uint256 maxLevel);
    event SetBaseURI(string baseURI);

    // View functions
    function baseURI() external view returns (string memory);
    function maxLevel() external view returns (uint256);
    function level(uint256 tokenId) external view returns (uint256);
    function minter(address account) external view returns (bool);
    function currentIndex() external view returns (uint256);
    function tokenURI(uint256 tokenId) external view returns (string memory);

    // Owner functions
    function setBaseURI(string memory _baseUri) external;
    function setMaxLevel(uint256 _maxLevel) external;
    function setMinter(address _minter, bool status) external;
    function setTokenURI(uint256 _level, string memory _tokenURI) external;

    // Minter functions
    function mint(address to, uint256 _level) external;

    // Public functions
    function burn(uint256 tokenId) external;
}
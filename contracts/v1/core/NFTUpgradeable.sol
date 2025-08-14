// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts-upgradeable/token/ERC721/ERC721Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

contract NFTUpgradeable is
    Initializable,
    ERC721Upgradeable,
    OwnableUpgradeable
{
    string public baseURI;
    uint256 public maxLevel;
    mapping(uint256 => uint256) public level;
    mapping(address => bool) public minter;
    mapping(uint256 => string) private _tokenURIs;
    uint256 public currentIndex;

    modifier onlyMinter() {
        require(minter[msg.sender], "Only Minter");
        _;
    }

    event SetMinter(address minter, bool status, uint256 blockTime);
    event SetMaxLevel(uint256 maxLevel);
    event SetBaseURI(string baseURI);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name,
        string memory symbol,
        uint256 _maxLevel,
        string memory _baseUri,
        address initialOwner
    ) public initializer {
        __ERC721_init(name, symbol);
        __Ownable_init(initialOwner);

        maxLevel = _maxLevel;
        baseURI = _baseUri;
        currentIndex = 1;
    }

    function setBaseURI(string memory _baseUri) public onlyOwner {
        baseURI = _baseUri;
        emit SetBaseURI(_baseUri);
    }

    function setMaxLevel(uint256 _maxLevel) external onlyOwner {
        maxLevel = _maxLevel;
        emit SetMaxLevel(_maxLevel);
    }

    function setMinter(address _minter, bool status) external onlyOwner {
        minter[_minter] = status;
        emit SetMinter(_minter, status, block.timestamp);
    }

    function mint(address to, uint256 _level) public onlyMinter {
        require(_level > 0 && _level <= maxLevel, "level wrong");
        _safeMint(to, currentIndex);
        level[currentIndex] = _level;
        currentIndex += 1;
    }

    function burn(uint256 tokenId) external {
        require(
            _isAuthorized(ownerOf(tokenId), _msgSender(), tokenId),
            "Not owner nor approved"
        );
        _burn(tokenId);
    }

    function setTokenURI(
        uint256 _level,
        string memory _tokenURI
    ) external onlyOwner {
        _tokenURIs[_level] = _tokenURI;
    }

    function tokenURI(
        uint256 tokenId
    ) public view virtual override returns (string memory) {
        _requireOwned(tokenId);

        string memory baseUri = baseURI;
        uint256 _level = level[tokenId];
        return
            bytes(baseUri).length > 0 && bytes(_tokenURIs[_level]).length > 0
                ? string.concat(baseUri, _tokenURIs[_level])
                : "";
    }

    //lấy danh sách tokenId NFT của owner
    function tokensOfOwner(
        address owner
    ) external view returns (uint256[] memory) {
        uint256 count = balanceOf(owner);
        uint256[] memory tokenIds = new uint256[](count);
        uint256 index = 0;
        for (uint256 tokenId = 1; tokenId < currentIndex; tokenId++) {
            // try/catch để tránh revert nếu token chưa mint
            try this.ownerOf(tokenId) returns (address tokenOwner) {
                if (tokenOwner == owner) {
                    tokenIds[index] = tokenId;
                    index++;
                }
            } catch {}
        }
        return tokenIds;
    }

    function getVersion() external pure virtual returns (string memory) {
        return "1.0.0";
    }
}

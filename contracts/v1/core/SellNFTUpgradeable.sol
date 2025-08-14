// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "../interfaces/INFT.sol";

contract SellNFTUpgradeable is Initializable, OwnableUpgradeable {
    using SafeERC20 for IERC20;
    address public nft;
    address public treasury;
    uint256 public priceBNB;
    uint256 public priceToken;
    address public token;
    uint256 private nonce;
    mapping(uint256 => uint256) public rarityRates;
    uint256 public maxRarityRate;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _nft,
        address _treasury,
        uint256 _priceBNB,
        uint256 _priceToken,
        address _token,
        uint256[] memory _rarityRates,
        uint256 _maxRarityRate
    ) public initializer {
        __Ownable_init(msg.sender);
        nft = _nft;
        treasury = _treasury;
        priceBNB = _priceBNB;
        priceToken = _priceToken;
        token = _token;
        require(
            _maxRarityRate > 0 && _rarityRates.length > 0,
            "Max rarity rate must be greater than 0 and rarity rates length must be greater than 0"
        );
        require(
            _rarityRates.length == INFT(nft).maxLevel(),
            "Rarity rates length wrong"
        );
        for (uint256 i = 0; i < _rarityRates.length; i++) {
            rarityRates[i + 1] = _rarityRates[i];
        }
        maxRarityRate = _maxRarityRate;
        nonce = 0;
    }

    event SetNFT(address nft, uint256 blockTime);
    event SetTreasury(address treasury, uint256 blockTime);
    event SetPrice(uint256 price, string typePrice, uint256 blockTime);
    event SetToken(address token, uint256 blockTime);
    event SetRarityRate(uint256 level, uint256 rarityRate, uint256 blockTime);
    event SetMaxRarityRate(uint256 maxRarityRate, uint256 blockTime);
    event Buy(uint256 price, string typeBuy, uint256 blockTime);

    function setNFT(address _nft) external onlyOwner {
        nft = _nft;
        emit SetNFT(_nft, block.timestamp);
    }

    function setTreasury(address _treasury) external onlyOwner {
        treasury = _treasury;
        emit SetTreasury(_treasury, block.timestamp);
    }

    function setPriceBNB(uint256 _price) external onlyOwner {
        priceBNB = _price;
        emit SetPrice(_price, "bnb", block.timestamp);
    }

    function setPriceToken(uint256 _price) external onlyOwner {
        priceToken = _price;
        emit SetPrice(_price, "token", block.timestamp);
    }

    function setToken(address _token) external onlyOwner {
        token = _token;
        emit SetToken(_token, block.timestamp);
    }

    function setRarityRate(
        uint256 _level,
        uint256 _rarityRate
    ) external onlyOwner {
        require(
            _rarityRate <= maxRarityRate,
            "Rarity rate must be less than max rarity rate"
        );
        rarityRates[_level] = _rarityRate;
        emit SetRarityRate(_level, _rarityRate, block.timestamp);
    }

    function setMaxRarityRate(uint256 _maxRarityRate) external onlyOwner {
        require(_maxRarityRate > 0, "Total rarity rate must be greater than 0");
        maxRarityRate = _maxRarityRate;
        emit SetMaxRarityRate(_maxRarityRate, block.timestamp);
    }

    function buyWithBNB(uint256 amount) external payable {
        require(address(nft) != address(0), "NFT not set");
        require(amount > 0, "Amount must be greater than 0");
        uint256 value = amount * priceBNB;
        require(value == msg.value, "Amount Wrong");
        (bool success, ) = payable(treasury).call{value: value}("");
        require(success, "Transfer failed.");
        for (uint256 i = 0; i < amount; i++) {
            uint256 levelTokenId = randomLevel();
            INFT(nft).mint(msg.sender, levelTokenId);
            emit Buy(priceBNB, "bnb", block.timestamp);
        }
    }

    function buyWithToken(uint256 amount) external {
        require(address(nft) != address(0), "NFT not set");
        require(token != address(0), "Token not set");
        require(amount > 0, "Amount must be greater than 0");
        uint256 value = amount * priceToken;

        IERC20(token).safeTransferFrom(msg.sender, treasury, value);

        for (uint256 i = 0; i < amount; i++) {
            uint256 levelTokenId = randomLevel();
            INFT(nft).mint(msg.sender, levelTokenId);
            emit Buy(priceToken, "token", block.timestamp);
        }
    }

    function randomLevel() internal returns (uint256) {
        uint256 maxLevel = INFT(nft).maxLevel();
        nonce++;
        uint256 randomValue = uint256(
            keccak256(
                abi.encodePacked(
                    block.timestamp,
                    block.prevrandao,
                    msg.sender,
                    gasleft(),
                    nonce
                )
            )
        ) % maxRarityRate;
        for (uint256 i = 1; i <= maxLevel; i++) {
            if (randomValue <= rarityRates[i]) return i;
        }
        return 1;
    }

    function getVersion() external pure virtual returns (string memory) {
        return "1.0.0";
    }
}

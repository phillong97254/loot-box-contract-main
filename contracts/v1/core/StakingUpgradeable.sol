// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC721/utils/ERC721Holder.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "../interfaces/INFT.sol";

/**
 * @title Staking
 * @dev Implementation of the staking contract
 */
contract StakingUpgradeable is Initializable, OwnableUpgradeable, ERC721Holder {
    using SafeERC20 for IERC20;
    uint256 public denominator;
    address public nft;
    address public token;
    mapping(address => uint256) public nftStaked;
    mapping(address => uint256) public tokenStaked;
    mapping(address => uint256) public stakedAt;
    uint256 public totalUsers;
    uint256 public totalStakedNFT;
    uint256 public totalStakedToken;
    uint256 public lockPeriod;
    address public treasury;
    uint256 public rewardRate;
    mapping(uint256 => uint256) public rewardRateMultiplierByNFT;
    mapping(uint256 => uint256) public nftUsage;
    mapping(uint256 => uint256) public nftLimitUsage;
    uint256 public minStakeAmount;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _nft,
        address _token,
        uint256 _lockPeriod,
        address _treasury,
        uint256 _rewardRate,
        uint256 _minStakeAmount
    ) public initializer {
        __Ownable_init(msg.sender);
        nft = _nft;
        token = _token;
        lockPeriod = _lockPeriod;
        treasury = _treasury;
        rewardRate = _rewardRate;
        minStakeAmount = _minStakeAmount;
        denominator = 100;
    }

    event SetNFT(address nft, uint256 timestamp);
    event SetToken(address token, uint256 timestamp);
    event Stake(address indexed user, uint256 tokenId, uint256 amount);
    event Unstake(address indexed user, uint256 tokenId);
    event SetLockPeriod(uint256 lockPeriod, uint256 timestamp);
    event SetTreasury(address treasury, uint256 timestamp);
    event SetRewardRate(uint256 rewardRate, uint256 timestamp);
    event SetRewardRateMultiplierByNFT(
        uint256 level,
        uint256 rewardRateMultiplier,
        uint256 timestamp
    );
    event SetDenominator(uint256 denominator, uint256 timestamp);
    event SetNftLimitUsage(
        uint256 level,
        uint256 nftLimitUsage,
        uint256 timestamp
    );
    event SetMinStakeAmount(uint256 minStakeAmount, uint256 timestamp);

    modifier onlyNotStaking() {
        require(
            nftStaked[_msgSender()] == 0 && tokenStaked[_msgSender()] == 0,
            "user is staking"
        );
        _;
    }

    modifier onlyStaking() {
        require(
            nftStaked[_msgSender()] > 0 || tokenStaked[_msgSender()] > 0,
            "user is not staking"
        );
        _;
    }

    function setNFT(address _nft) external onlyOwner {
        nft = _nft;
        emit SetNFT(_nft, block.timestamp);
    }

    function setToken(address _token) external onlyOwner {
        token = _token;
        emit SetToken(_token, block.timestamp);
    }

    function setLockPeriod(uint256 _lockPeriod) external onlyOwner {
        lockPeriod = _lockPeriod;
        emit SetLockPeriod(_lockPeriod, block.timestamp);
    }

    function setTreasury(address _treasury) external onlyOwner {
        treasury = _treasury;
        emit SetTreasury(_treasury, block.timestamp);
    }

    function setRewardRate(uint256 _rewardRate) external onlyOwner {
        rewardRate = _rewardRate;
        emit SetRewardRate(_rewardRate, block.timestamp);
    }

    function setDenominator(uint256 _denominator) external onlyOwner {
        denominator = _denominator;
        emit SetDenominator(_denominator, block.timestamp);
    }

    function setRewardRateMultiplierByNFT(
        uint256 _rewardRateMultiplier,
        uint256 level
    ) external onlyOwner {
        require(level > 0 && level <= INFT(nft).maxLevel(), "Level invalid");
        rewardRateMultiplierByNFT[level] = _rewardRateMultiplier;
        emit SetRewardRateMultiplierByNFT(
            level,
            _rewardRateMultiplier,
            block.timestamp
        );
    }

    function setNftLimitUsage(
        uint256 _nftLimitUsage,
        uint256 level
    ) external onlyOwner {
        require(level > 0 && level <= INFT(nft).maxLevel(), "Level invalid");
        nftLimitUsage[level] = _nftLimitUsage;
        emit SetNftLimitUsage(level, _nftLimitUsage, block.timestamp);
    }

    function setMinStakeAmount(uint256 _minStakeAmount) external onlyOwner {
        minStakeAmount = _minStakeAmount;
        emit SetMinStakeAmount(_minStakeAmount, block.timestamp);
    }

    function stake(
        uint256 _amount,
        uint256 tokenId
    ) external virtual onlyNotStaking {
        uint256 maxTokenId = INFT(nft).currentIndex();
        require(tokenId < maxTokenId, "Token ID invalid");
        require(_amount >= minStakeAmount, "Amount invalid");
        totalUsers++;
        totalStakedToken += _amount;
        if (tokenId > 0) {
            require(
                INFT(nft).ownerOf(tokenId) == msg.sender,
                "only owner can stake"
            );
            uint256 level = INFT(nft).level(tokenId);
            require(
                nftUsage[tokenId] < nftLimitUsage[level],
                "NFT limit reached"
            );
            totalStakedNFT++;
            IERC721(nft).safeTransferFrom(
                _msgSender(),
                address(treasury),
                tokenId
            );
            nftStaked[_msgSender()] = tokenId;
            nftUsage[tokenId]++;
        }

        IERC20(token).safeTransferFrom(
            _msgSender(),
            address(treasury),
            _amount
        );

        tokenStaked[_msgSender()] = _amount;
        stakedAt[_msgSender()] = block.timestamp;

        emit Stake(_msgSender(), tokenId, _amount);
    }

    function unstake() external virtual onlyStaking {
        uint256 tokenId = nftStaked[_msgSender()];
        totalStakedToken -= tokenStaked[_msgSender()];
        totalUsers--;

        uint256 amount = tokenStaked[_msgSender()];
        if (lockPeriod + stakedAt[_msgSender()] <= block.timestamp) {
            uint256 _reward = (amount * rewardRate) / denominator;
            if (tokenId > 0) {
                uint256 rewardRateMultiplier = rewardRateMultiplierByNFT[
                    INFT(nft).level(tokenId)
                ];
                if (rewardRateMultiplier > 0) {
                    _reward = (_reward * rewardRateMultiplier) / denominator;
                }
            }
            amount += _reward;
        }

        delete tokenStaked[_msgSender()];

        if (tokenId > 0) {
            totalStakedNFT--;
            delete nftStaked[_msgSender()];
            IERC721(nft).safeTransferFrom(
                address(treasury),
                _msgSender(),
                tokenId
            );
        }

        IERC20(token).safeTransferFrom(address(treasury), _msgSender(), amount);

        emit Unstake(_msgSender(), tokenId);
    }

    //Tính toán và trả về số lượng phần thưởng (reward) mà user đã tích lũy được từ việc stake, nhưng chưa claim hoặc nhận.
    function earned(address user) public view virtual returns (uint256) {
        if (tokenStaked[user] == 0) return 0;
        uint256 amount = tokenStaked[user];
        uint256 reward = 0;
        if (block.timestamp >= stakedAt[user] + lockPeriod) {
            reward = (amount * rewardRate) / denominator;
            uint256 tokenId = nftStaked[user];
            if (tokenId > 0) {
                uint256 rewardRateMultiplier = rewardRateMultiplierByNFT[
                    INFT(nft).level(tokenId)
                ];
                if (rewardRateMultiplier > 0) {
                    reward = (reward * rewardRateMultiplier) / denominator;
                }
            }
        }
        return reward;
    }

    function getVersion() external pure virtual returns (string memory) {
        return "1.0.0";
    }
}

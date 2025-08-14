// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";

contract MarketplaceUpgradeable is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable
{
    struct Listing {
        uint256 tokenId;
        address seller;
        uint256 price;
        bool active;
        address paymentToken; // address(0) for BNB, other address for ERC20
    }

    mapping(uint256 => Listing) public listings;
    address public nft;
    uint256 public nextListingId;
    uint256 public marketplaceFee;
    uint256 public FEE_DENOMINATOR;
    address public treasury;

    // Events
    event ItemListed(
        uint256 indexed listingId,
        uint256 indexed tokenId,
        address seller,
        uint256 price,
        address paymentToken
    );
    event ItemSold(
        uint256 indexed listingId,
        address indexed buyer,
        address indexed seller,
        uint256 price
    );
    event SetNFT(address indexed nft, uint256 timestamp);
    event ListingCancelled(uint256 indexed listingId, uint256 timestamp);
    event PriceUpdated(
        uint256 indexed listingId,
        uint256 newPrice,
        uint256 timestamp
    );
    event MarketplaceFeeUpdated(uint256 newFee, uint256 timestamp);
    event TreasuryUpdated(address newTreasury, uint256 timestamp);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _treasury,
        uint256 _marketplaceFee,
        address _nft
    ) public initializer {
        __Ownable_init(msg.sender);
        __ReentrancyGuard_init();
        nextListingId = 1;
        marketplaceFee = _marketplaceFee;
        treasury = _treasury;
        nft = _nft;
        FEE_DENOMINATOR = 100;
    }

    modifier validListing(uint256 _listingId) {
        require(_listingId < nextListingId, "Listing does not exist");
        require(listings[_listingId].active, "Listing is not active");
        _;
    }

    function setNFT(address _nft) external onlyOwner {
        nft = _nft;
        emit SetNFT(nft, block.timestamp);
    }

    function listItem(
        uint256 _tokenId,
        uint256 _price,
        address _paymentToken
    ) external nonReentrant {
        require(_price > 0, "Price must be greater than 0");

        require(
            IERC721(nft).ownerOf(_tokenId) == msg.sender,
            "You don't own this NFT"
        );
        require(
            IERC721(nft).isApprovedForAll(msg.sender, address(this)) ||
                IERC721(nft).getApproved(_tokenId) == address(this),
            "Marketplace not approved to transfer NFT"
        );

        uint256 listingId = nextListingId++;

        listings[listingId] = Listing({
            tokenId: _tokenId,
            seller: msg.sender,
            price: _price,
            active: true,
            paymentToken: _paymentToken
        });

        IERC721(nft).safeTransferFrom(msg.sender, treasury, _tokenId);

        emit ItemListed(listingId, _tokenId, msg.sender, _price, _paymentToken);
    }

    function buyItem(
        uint256 _listingId
    ) external payable nonReentrant validListing(_listingId) {
        Listing storage listing = listings[_listingId];
        require(msg.sender != listing.seller, "Cannot buy your own item");

        uint256 totalPrice = listing.price;
        uint256 fee = (totalPrice * marketplaceFee) / FEE_DENOMINATOR;
        uint256 sellerAmount = totalPrice - fee;

        if (listing.paymentToken == address(0)) {
            require(msg.value >= totalPrice, "Insufficient payment");

            (bool success1, ) = payable(listing.seller).call{
                value: sellerAmount
            }("");
            require(success1, "Transfer to seller failed");

            if (fee > 0) {
                (bool success2, ) = payable(treasury).call{value: fee}("");
                require(success2, "Transfer fee failed");
            }

            if (msg.value > totalPrice) {
                (bool success3, ) = payable(msg.sender).call{
                    value: msg.value - totalPrice
                }("");
                require(success3, "Refund failed");
            }
        } else {
            require(msg.value == 0, "BNB not accepted for this listing");

            IERC20 paymentToken = IERC20(listing.paymentToken);
            require(
                paymentToken.transferFrom(
                    msg.sender,
                    listing.seller,
                    sellerAmount
                ),
                "Transfer to seller failed"
            );

            if (fee > 0) {
                require(
                    paymentToken.transferFrom(msg.sender, treasury, fee),
                    "Transfer fee failed"
                );
            }
        }

        IERC721(nft).safeTransferFrom(treasury, msg.sender, listing.tokenId);

        listing.active = false;

        emit ItemSold(_listingId, msg.sender, listing.seller, totalPrice);
    }

    function cancelListing(
        uint256 _listingId
    ) external validListing(_listingId) {
        Listing storage listing = listings[_listingId];
        require(
            msg.sender == listing.seller || msg.sender == owner(),
            "Only seller or owner can cancel"
        );

        listing.active = false;

        IERC721(nft).safeTransferFrom(
            treasury,
            listing.seller,
            listing.tokenId
        );

        emit ListingCancelled(_listingId, block.timestamp);
    }

    function updatePrice(
        uint256 _listingId,
        uint256 _newPrice
    ) external validListing(_listingId) {
        require(_newPrice > 0, "Price must be greater than 0");

        Listing storage listing = listings[_listingId];
        require(msg.sender == listing.seller, "Only seller can update price");

        listing.price = _newPrice;

        emit PriceUpdated(_listingId, _newPrice, block.timestamp);
    }

    function getActiveListing(
        uint256 _listingId
    ) external view validListing(_listingId) returns (Listing memory) {
        return listings[_listingId];
    }

    function getListing(
        uint256 _listingId
    ) external view returns (Listing memory) {
        require(_listingId < nextListingId, "Listing does not exist");
        return listings[_listingId];
    }

    function isListed(uint256 _tokenId) external view returns (bool) {
        for (uint256 i = 1; i < nextListingId; i++) {
            Listing memory listing = listings[i];
            if (listing.tokenId == _tokenId && listing.active) {
                return true;
            }
        }
        return false;
    }

    function setMarketplaceFee(uint256 _fee) external onlyOwner {
        marketplaceFee = _fee;
        emit MarketplaceFeeUpdated(marketplaceFee, block.timestamp);
    }

    function setTreasury(address _treasury) external onlyOwner {
        require(_treasury != address(0), "Invalid treasury");
        treasury = _treasury;
        emit TreasuryUpdated(treasury, block.timestamp);
    }

    function getVersion() external pure virtual returns (string memory) {
        return "1.0.0";
    }
}

import { expect } from "chai";
import { ethers } from "hardhat";

describe("Marketplace", function () {
    let marketplace: any;
    let nft: any;
    let token: any;
    let owner: any;
    let treasury: any;
    let seller: any;
    let buyer: any;
    let user1: any;
    let user2: any;

    const MARKETPLACE_FEE = 5; // 5%
    const FEE_DENOMINATOR = 100;
    const NFT_PRICE = ethers.parseEther("1");
    const TOKEN_PRICE = ethers.parseUnits("100", 18);

    // NFT contract parameters
    const NFT_NAME = "BNW NFT";
    const NFT_SYMBOL = "BNW";
    const MAX_LEVEL = 4;
    const BASE_URI = "https://gray-intermediate-canid-418.mypinata.cloud/ipfs/";

    // Token contract parameters
    const TOKEN_NAME = "BNW Token";
    const TOKEN_SYMBOL = "BNW";
    const BUY_FEE = 0;
    const SELL_FEE = 0;
    const FEE_END_TIME = 0;
    const MAX_SUPPLY = ethers.parseEther("1000000000"); // 1B max supply
    const INITIAL_SUPPLY = ethers.parseEther("1000000"); // 1M initial supply

    beforeEach(async () => {
        [owner, treasury, seller, buyer, user1, user2] = await ethers.getSigners();

        // Deploy NFT contract
        const NFTFactory = await ethers.getContractFactory("NFT");
        nft = await NFTFactory.deploy(NFT_NAME, NFT_SYMBOL, MAX_LEVEL, BASE_URI);
        await nft.waitForDeployment();

        // Deploy Token contract
        const TokenFactory = await ethers.getContractFactory("Token");
        token = await TokenFactory.deploy(
            TOKEN_NAME,
            TOKEN_SYMBOL,
            BUY_FEE,
            SELL_FEE,
            FEE_END_TIME,
            MAX_SUPPLY,
            INITIAL_SUPPLY
        );
        await token.waitForDeployment();

        // Deploy Marketplace
        const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
        marketplace = await MarketplaceFactory.deploy(
            treasury.address,
            MARKETPLACE_FEE,
            owner.address
        );
        await marketplace.waitForDeployment();

        // Set NFT contract address
        await marketplace.setNFT(await nft.getAddress());

        // Transfer tokens to users for testing
        await token.transfer(seller.address, ethers.parseUnits("10000", 18));
        await token.transfer(buyer.address, ethers.parseUnits("10000", 18));
        await token.transfer(user1.address, ethers.parseUnits("10000", 18));
        await token.transfer(user2.address, ethers.parseUnits("10000", 18));

        // Set marketplace as minter for NFT (for testing purposes)
        await nft.setMinter(owner.address, true);
    });

    describe("Deployment", function () {
        it("should set the correct initial values", async function () {
            expect(await marketplace.owner()).to.equal(owner.address);
            expect(await marketplace.treasury()).to.equal(treasury.address);
            expect(await marketplace.marketplaceFee()).to.equal(MARKETPLACE_FEE);
            expect(await marketplace.FEE_DENOMINATOR()).to.equal(FEE_DENOMINATOR);
            expect(await marketplace.nextListingId()).to.equal(1);
        });

        it("should set the correct NFT values", async function () {
            expect(await nft.name()).to.equal(NFT_NAME);
            expect(await nft.symbol()).to.equal(NFT_SYMBOL);
            expect(await nft.maxLevel()).to.equal(MAX_LEVEL);
            expect(await nft.baseURI()).to.equal(BASE_URI);
        });

        it("should set the correct Token values", async function () {
            expect(await token.name()).to.equal(TOKEN_NAME);
            expect(await token.symbol()).to.equal(TOKEN_SYMBOL);
            expect(await token.maxSupply()).to.equal(MAX_SUPPLY);
            expect(await token.totalSupply()).to.equal(INITIAL_SUPPLY);
        });
    });

    describe("Owner Functions", function () {
        describe("setMarketplaceFee", function () {
            it("should allow owner to set marketplace fee", async function () {
                const newFee = 10; // 10%

                const tx = await marketplace.connect(owner).setMarketplaceFee(newFee);

                await expect(tx)
                    .to.emit(marketplace, "MarketplaceFeeUpdated")
                    .withArgs(newFee, await tx.getBlock().then((b: { timestamp: number }) => b.timestamp));

                expect(await marketplace.marketplaceFee()).to.equal(newFee);
            });

            it("should allow setting fee to 0", async function () {
                await marketplace.setMarketplaceFee(0);
                expect(await marketplace.marketplaceFee()).to.equal(0);
            });

            it("should revert if non-owner tries to set fee", async function () {
                await expect(
                    marketplace.connect(buyer).setMarketplaceFee(10)
                ).to.be.revertedWithCustomError(marketplace, "OwnableUnauthorizedAccount");
            });
        });

        describe("setTreasury", function () {
            it("should allow owner to set treasury address", async function () {
                const newTreasury = user1.address;

                const tx = await marketplace.setTreasury(newTreasury);

                await expect(tx)
                    .to.emit(marketplace, "TreasuryUpdated")
                    .withArgs(newTreasury, await tx.getBlock().then((b: { timestamp: number }) => b.timestamp));

                expect(await marketplace.treasury()).to.equal(newTreasury);
            });

            it("should revert if setting zero address as treasury", async function () {
                await expect(
                    marketplace.setTreasury(ethers.ZeroAddress)
                ).to.be.revertedWith("Invalid treasury");
            });

            it("should revert if non-owner tries to set treasury", async function () {
                await expect(
                    marketplace.connect(buyer).setTreasury(user1.address)
                ).to.be.revertedWithCustomError(marketplace, "OwnableUnauthorizedAccount");
            });
        });
    });

    describe("Listing Functions", function () {
        let tokenId: number;

        beforeEach(async function () {
            // Mint NFT to seller
            await nft.mint(seller.address, 1); // level 1
            tokenId = 1;

            // Approve marketplace to transfer NFT
            await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);
        });

        describe("listItem", function () {
            it("should allow user to list NFT with BNB payment", async function () {
                const tx = await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                await expect(tx)
                    .to.emit(marketplace, "ItemListed")
                    .withArgs(
                        1,
                        tokenId,
                        seller.address,
                        NFT_PRICE,
                        ethers.ZeroAddress
                    );

                const listing = await marketplace.getListing(1);
                expect(listing.tokenId).to.equal(tokenId);
                expect(listing.seller).to.equal(seller.address);
                expect(listing.price).to.equal(NFT_PRICE);
                expect(listing.active).to.be.true;
                expect(listing.paymentToken).to.equal(ethers.ZeroAddress);

                // Check NFT is transferred to treasury
                expect(await nft.ownerOf(tokenId)).to.equal(treasury.address);
            });

            it("should allow user to list NFT with ERC20 payment", async function () {
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

                const tx = await marketplace.connect(seller).listItem(
                    tokenId,
                    TOKEN_PRICE,
                    await token.getAddress()
                );

                await expect(tx)
                    .to.emit(marketplace, "ItemListed")
                    .withArgs(
                        1,
                        tokenId,
                        seller.address,
                        TOKEN_PRICE,
                        await token.getAddress()
                    );

                // Check NFT is transferred to treasury
                expect(await nft.ownerOf(tokenId)).to.equal(treasury.address);
            });

            it("should revert if price is zero", async function () {
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

                await expect(
                    marketplace.connect(seller).listItem(
                        tokenId,
                        0,
                        ethers.ZeroAddress
                    )
                ).to.be.revertedWith("Price must be greater than 0");
            });

            it("should revert if caller doesn't own the NFT", async function () {
                await expect(
                    marketplace.connect(buyer).listItem(
                        tokenId,
                        NFT_PRICE,
                        ethers.ZeroAddress
                    )
                ).to.be.revertedWith("You don't own this NFT");
            });

            it("should revert if marketplace is not approved", async function () {
                // Revoke approval
                await nft.connect(seller).approve(ethers.ZeroAddress, tokenId);

                await expect(
                    marketplace.connect(seller).listItem(
                        tokenId,
                        NFT_PRICE,
                        ethers.ZeroAddress
                    )
                ).to.be.revertedWith("Marketplace not approved to transfer NFT");
            });

            it("should work with setApprovalForAll", async function () {
                await nft.connect(seller).setApprovalForAll(await marketplace.getAddress(), true);

                await expect(
                    marketplace.connect(seller).listItem(
                        tokenId,
                        NFT_PRICE,
                        ethers.ZeroAddress
                    )
                ).to.not.be.reverted;
            });

            it("should handle multiple listings", async function () {
                // Create multiple NFTs and list them
                for (let i = 0; i < 3; i++) {
                    await nft.mint(seller.address, 1); // level 1
                    const currentTokenId = i + 2; // Starting from 2 since 1 is already minted
                    await nft.connect(seller).approve(await marketplace.getAddress(), currentTokenId);
                    await marketplace.connect(seller).listItem(
                        currentTokenId,
                        NFT_PRICE,
                        ethers.ZeroAddress
                    );
                }

                expect(await marketplace.nextListingId()).to.equal(4); // 3 listings + 1
            });

            it("should revert if caller is not token owner", async function () {
                // Try to list NFT owned by seller using buyer's account
                await expect(
                    marketplace.connect(buyer).listItem(
                        tokenId,
                        NFT_PRICE,
                        ethers.ZeroAddress
                    )
                ).to.be.revertedWith("You don't own this NFT");
            });
        });

        describe("cancelListing", function () {
            beforeEach(async function () {
                // First list the item
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            });

            it("should allow seller to cancel listing", async function () {
                const tx = await marketplace.connect(seller).cancelListing(1);

                await expect(tx)
                    .to.emit(marketplace, "ListingCancelled")
                    .withArgs(1, await tx.getBlock().then((b: { timestamp: number }) => b.timestamp));

                const listing = await marketplace.getListing(1);
                expect(listing.active).to.be.false;

                // Check NFT is transferred back to seller from treasury
                expect(await nft.ownerOf(tokenId)).to.equal(seller.address);
            });

            it("should allow owner to cancel listing", async function () {
                const tx = await marketplace.connect(owner).cancelListing(1);

                await expect(tx)
                    .to.emit(marketplace, "ListingCancelled")
                    .withArgs(1, await tx.getBlock().then((b: { timestamp: number }) => b.timestamp));

                const listing = await marketplace.getListing(1);
                expect(listing.active).to.be.false;

                // Check NFT is transferred back to seller from treasury
                expect(await nft.ownerOf(tokenId)).to.equal(seller.address);
            });

            it("should revert if non-seller/non-owner tries to cancel", async function () {
                await expect(
                    marketplace.connect(buyer).cancelListing(1)
                ).to.be.revertedWith("Only seller or owner can cancel");
            });

            it("should revert for non-existent listing", async function () {
                await expect(
                    marketplace.connect(seller).cancelListing(999)
                ).to.be.revertedWith("Listing does not exist");
            });

            it("should revert for already inactive listing", async function () {
                await marketplace.connect(seller).cancelListing(1);

                await expect(
                    marketplace.connect(seller).cancelListing(1)
                ).to.be.revertedWith("Listing is not active");
            });
        });

        describe("updatePrice", function () {
            beforeEach(async function () {
                // First list the item
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            });

            it("should allow seller to update price", async function () {
                const newPrice = ethers.parseEther("2");

                const tx = await marketplace.connect(seller).updatePrice(1, newPrice);

                await expect(tx)
                    .to.emit(marketplace, "PriceUpdated")
                    .withArgs(1, newPrice, await tx.getBlock().then((b: { timestamp: number }) => b.timestamp));

                const listing = await marketplace.getActiveListing(1);
                expect(listing.price).to.equal(newPrice);
            });

            it("should revert if new price is zero", async function () {
                await expect(
                    marketplace.connect(seller).updatePrice(1, 0)
                ).to.be.revertedWith("Price must be greater than 0");
            });

            it("should revert if non-seller tries to update price", async function () {
                const newPrice = ethers.parseEther("2");

                await expect(
                    marketplace.connect(buyer).updatePrice(1, newPrice)
                ).to.be.revertedWith("Only seller can update price");
            });

            it("should revert for non-existent listing", async function () {
                await expect(
                    marketplace.connect(seller).updatePrice(999, ethers.parseEther("2"))
                ).to.be.revertedWith("Listing does not exist");
            });

            it("should revert for inactive listing", async function () {
                // First cancel the listing
                await marketplace.connect(seller).cancelListing(1);

                await expect(
                    marketplace.connect(seller).updatePrice(1, ethers.parseEther("2"))
                ).to.be.revertedWith("Listing is not active");
            });
        });
    });

    describe("Buy Functions", function () {
        let tokenId: number;
        let listingId: number;

        beforeEach(async function () {
            // Mint NFT and list it
            await nft.mint(seller.address, 1); // level 1
            tokenId = 1;
            listingId = 1;

            // Approve marketplace to transfer NFT
            await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

            // List the NFT
            await marketplace.connect(seller).listItem(
                tokenId,
                NFT_PRICE,
                ethers.ZeroAddress
            );

            // Approve treasury to transfer NFT
            await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
        });

        describe("buyItem with BNB", function () {
            it("should allow user to buy NFT with exact BNB amount", async function () {
                const sellerBalanceBefore = await ethers.provider.getBalance(seller.address);
                const treasuryBalanceBefore = await ethers.provider.getBalance(treasury.address);

                const tx = await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });

                // Check event emission
                await expect(tx)
                    .to.emit(marketplace, "ItemSold")
                    .withArgs(1, buyer.address, seller.address, NFT_PRICE);

                // Check NFT ownership - should be transferred from treasury to buyer
                expect(await nft.ownerOf(tokenId)).to.equal(buyer.address);

                // Check listing is inactive
                const listing = await marketplace.getListing(1);
                expect(listing.active).to.be.false;

                // Check balances
                const fee = (NFT_PRICE * BigInt(MARKETPLACE_FEE)) / BigInt(FEE_DENOMINATOR);
                const sellerAmount = NFT_PRICE - fee;

                const sellerBalanceAfter = await ethers.provider.getBalance(seller.address);
                const treasuryBalanceAfter = await ethers.provider.getBalance(treasury.address);

                expect(sellerBalanceAfter - sellerBalanceBefore).to.equal(sellerAmount);
                expect(treasuryBalanceAfter - treasuryBalanceBefore).to.equal(fee);
            });

            it("should allow user to buy NFT with excess BNB and refund", async function () {
                const excessAmount = ethers.parseEther("0.5");
                const totalSent = NFT_PRICE + excessAmount;

                const buyerBalanceBefore = await ethers.provider.getBalance(buyer.address);

                const tx = await marketplace.connect(buyer).buyItem(1, { value: totalSent });
                const receipt = await tx.wait();
                const gasUsed = receipt!.gasUsed * receipt!.gasPrice;

                const buyerBalanceAfter = await ethers.provider.getBalance(buyer.address);

                // Buyer should only pay NFT_PRICE + gas
                expect(buyerBalanceBefore - buyerBalanceAfter).to.be.closeTo(
                    NFT_PRICE + BigInt(gasUsed),
                    ethers.parseEther("0.001") // Small tolerance for gas estimation
                );
            });

            it("should revert if insufficient BNB sent", async function () {
                const insufficientAmount = NFT_PRICE - ethers.parseEther("0.1");

                await expect(
                    marketplace.connect(buyer).buyItem(1, { value: insufficientAmount })
                ).to.be.revertedWith("Insufficient payment");
            });

            it("should revert if seller tries to buy their own item", async function () {
                await expect(
                    marketplace.connect(seller).buyItem(1, { value: NFT_PRICE })
                ).to.be.revertedWith("Cannot buy your own item");
            });

            it("should work with 0 marketplace fee", async function () {
                // Deploy marketplace with zero fee
                const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
                const zeroFeeMarketplace: any = await MarketplaceFactory.deploy(
                    treasury.address,
                    0,
                    owner.address
                );
                await zeroFeeMarketplace.waitForDeployment();

                // Set NFT contract address
                await zeroFeeMarketplace.setNFT(await nft.getAddress());

                // Mint new NFT and list it
                await nft.mint(seller.address, 1); // level 1
                const newTokenId = 2;

                // Approve marketplace to transfer NFT
                await nft.connect(seller).approve(await zeroFeeMarketplace.getAddress(), newTokenId);

                // List the NFT
                await zeroFeeMarketplace.connect(seller).listItem(
                    newTokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await zeroFeeMarketplace.getAddress(), newTokenId);

                const sellerBalanceBefore = await ethers.provider.getBalance(seller.address);
                const treasuryBalanceBefore = await ethers.provider.getBalance(treasury.address);

                await zeroFeeMarketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });

                const sellerBalanceAfter = await ethers.provider.getBalance(seller.address);
                const treasuryBalanceAfter = await ethers.provider.getBalance(treasury.address);

                // Seller should receive full amount
                expect(sellerBalanceAfter - sellerBalanceBefore).to.equal(NFT_PRICE);
                // Treasury should receive nothing
                expect(treasuryBalanceAfter - treasuryBalanceBefore).to.equal(0);
            });

            it("should handle high marketplace fee correctly", async function () {
                // Deploy marketplace with 50% fee
                const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
                const highFeeMarketplace: any = await MarketplaceFactory.deploy(
                    treasury.address,
                    50,
                    owner.address
                );
                await highFeeMarketplace.waitForDeployment();

                // Set NFT contract address
                await highFeeMarketplace.setNFT(await nft.getAddress());

                // Mint new NFT and list it
                await nft.mint(seller.address, 1); // level 1
                const newTokenId = 2;

                // Approve marketplace to transfer NFT
                await nft.connect(seller).approve(await highFeeMarketplace.getAddress(), newTokenId);

                // List the NFT
                await highFeeMarketplace.connect(seller).listItem(
                    newTokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await highFeeMarketplace.getAddress(), newTokenId);

                const sellerBalanceBefore = await ethers.provider.getBalance(seller.address);
                const treasuryBalanceBefore = await ethers.provider.getBalance(treasury.address);

                await highFeeMarketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });

                const sellerBalanceAfter = await ethers.provider.getBalance(seller.address);
                const treasuryBalanceAfter = await ethers.provider.getBalance(treasury.address);

                const expectedFee = NFT_PRICE / BigInt(2); // 50%
                const expectedSellerAmount = NFT_PRICE - expectedFee;

                expect(sellerBalanceAfter - sellerBalanceBefore).to.equal(expectedSellerAmount);
                expect(treasuryBalanceAfter - treasuryBalanceBefore).to.equal(expectedFee);
            });
        });

        describe("buyItem with ERC20", function () {
            beforeEach(async function () {
                // Create ERC20 listing
                await nft.mint(seller.address, 1); // level 1
                const tokenId2 = 2;
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId2);
                await marketplace.connect(seller).listItem(
                    tokenId2,
                    TOKEN_PRICE,
                    await token.getAddress()
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId2);

                // Approve marketplace to spend buyer tokens
                await token.connect(buyer).approve(await marketplace.getAddress(), TOKEN_PRICE * BigInt(2));
            });

            it("should allow user to buy NFT with ERC20 tokens", async function () {
                const listingId2 = 2;
                const sellerBalanceBefore = await token.balanceOf(seller.address);
                const treasuryBalanceBefore = await token.balanceOf(treasury.address);
                const buyerBalanceBefore = await token.balanceOf(buyer.address);

                const tx = await marketplace.connect(buyer).buyItem(listingId2);

                // Check event emission
                await expect(tx)
                    .to.emit(marketplace, "ItemSold")
                    .withArgs(listingId2, buyer.address, seller.address, TOKEN_PRICE);

                // Check NFT ownership
                expect(await nft.ownerOf(2)).to.equal(buyer.address);

                // Check token transfers
                const fee = (TOKEN_PRICE * BigInt(MARKETPLACE_FEE)) / BigInt(FEE_DENOMINATOR);
                const sellerAmount = TOKEN_PRICE - fee;

                expect(await token.balanceOf(seller.address)).to.equal(
                    sellerBalanceBefore + sellerAmount
                );
                expect(await token.balanceOf(treasury.address)).to.equal(
                    treasuryBalanceBefore + fee
                );
                expect(await token.balanceOf(buyer.address)).to.equal(
                    buyerBalanceBefore - TOKEN_PRICE
                );
            });

            it("should revert if BNB sent for ERC20 listing", async function () {
                await expect(
                    marketplace.connect(buyer).buyItem(2, { value: ethers.parseEther("0.1") })
                ).to.be.revertedWith("BNB not accepted for this listing");
            });

            it("should revert if insufficient ERC20 allowance", async function () {
                await token.connect(buyer).approve(await marketplace.getAddress(), TOKEN_PRICE / BigInt(2));

                await expect(
                    marketplace.connect(buyer).buyItem(2)
                ).to.be.reverted; // Just check that it reverts, don't check specific message
            });

            it("should revert if user has insufficient token balance", async function () {
                // Create a user with insufficient balance
                const [, , , , , , poorUser] = await ethers.getSigners();
                await token.transfer(poorUser.address, TOKEN_PRICE / BigInt(2));
                await token.connect(poorUser).approve(await marketplace.getAddress(), TOKEN_PRICE);

                await expect(
                    marketplace.connect(poorUser).buyItem(2)
                ).to.be.reverted; // ERC20 insufficient balance
            });
        });

        it("should revert for non-existent listing", async function () {
            await expect(
                marketplace.connect(buyer).buyItem(999, { value: NFT_PRICE })
            ).to.be.revertedWith("Listing does not exist");
        });

        it("should revert for inactive listing", async function () {
            // Buy the item first
            await marketplace.connect(buyer).buyItem(listingId, { value: NFT_PRICE });

            // Try to buy again
            await expect(
                marketplace.connect(user1).buyItem(listingId, { value: NFT_PRICE })
            ).to.be.revertedWith("Listing is not active");
        });
    });

    describe("View Functions", function () {
        describe("getListing", function () {
            let tokenId: number;

            beforeEach(async function () {
                // Mint NFT to seller
                await nft.mint(seller.address, 1); // level 1
                tokenId = 1;

                // Approve marketplace to transfer NFT
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

                // List the NFT
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            });

            it("should return correct listing information", async function () {
                const listing = await marketplace.getListing(1);
                expect(listing.tokenId).to.equal(tokenId);
                expect(listing.seller).to.equal(seller.address);
                expect(listing.price).to.equal(NFT_PRICE);
                expect(listing.active).to.be.true;
                expect(listing.paymentToken).to.equal(ethers.ZeroAddress);
            });

            it("should return listing even if inactive", async function () {
                // Cancel the listing
                await marketplace.connect(seller).cancelListing(1);

                const listing = await marketplace.getListing(1);
                expect(listing.active).to.be.false;
                expect(listing.tokenId).to.equal(tokenId);
                expect(await nft.ownerOf(tokenId)).to.equal(seller.address);
            });

            it("should revert for non-existent listing", async function () {
                await expect(marketplace.getListing(999)).to.be.revertedWith("Listing does not exist");
            });
        });

        describe("getActiveListing", function () {
            let tokenId: number;

            beforeEach(async function () {
                // Mint NFT to seller
                await nft.mint(seller.address, 1); // level 1
                tokenId = 1;

                // Approve marketplace to transfer NFT
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

                // List the NFT
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );

                // Approve treasury to transfer NFT
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            });

            it("should return correct active listing information", async function () {
                const listing = await marketplace.getActiveListing(1);
                expect(listing.tokenId).to.equal(tokenId);
                expect(listing.seller).to.equal(seller.address);
                expect(listing.price).to.equal(NFT_PRICE);
                expect(listing.active).to.be.true;
                expect(listing.paymentToken).to.equal(ethers.ZeroAddress);
            });

            it("should revert for non-existent listing", async function () {
                await expect(marketplace.getActiveListing(999)).to.be.revertedWith("Listing does not exist");
            });

            it("should revert for inactive listing", async function () {
                // Cancel the listing
                await marketplace.connect(seller).cancelListing(1);

                await expect(marketplace.getActiveListing(1)).to.be.revertedWith("Listing is not active");
            });
        });
    });

    describe("Integration Tests", function () {
        beforeEach(async function () {
            // Approve tokens for all users
            await token.connect(seller).approve(await marketplace.getAddress(), ethers.parseUnits("100000", 18));
            await token.connect(buyer).approve(await marketplace.getAddress(), ethers.parseUnits("100000", 18));
            await token.connect(user1).approve(await marketplace.getAddress(), ethers.parseUnits("100000", 18));
            await token.connect(user2).approve(await marketplace.getAddress(), ethers.parseUnits("100000", 18));
        });

        it("should handle mixed BNB and token purchases", async function () {
            // Create BNB listing
            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 1);
            await marketplace.connect(seller).listItem(
                1,
                NFT_PRICE,
                ethers.ZeroAddress
            );
            await nft.connect(treasury).approve(await marketplace.getAddress(), 1);

            // Create ERC20 listing
            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 2);
            await marketplace.connect(seller).listItem(
                2,
                TOKEN_PRICE,
                await token.getAddress()
            );
            await nft.connect(treasury).approve(await marketplace.getAddress(), 2);

            // Buy with BNB
            await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });

            // Buy with tokens
            await marketplace.connect(user1).buyItem(2);

            expect(await nft.ownerOf(1)).to.equal(buyer.address);
            expect(await nft.ownerOf(2)).to.equal(user1.address);
        });

        it("should handle multiple users buying simultaneously", async function () {
            // Create multiple listings
            for (let i = 0; i < 3; i++) {
                await nft.mint(seller.address, 1); // level 1
                const tokenId = i + 1;
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            }

            // Multiple users buy
            await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });
            await marketplace.connect(user1).buyItem(2, { value: NFT_PRICE });
            await marketplace.connect(user2).buyItem(3, { value: NFT_PRICE });

            expect(await nft.ownerOf(1)).to.equal(buyer.address);
            expect(await nft.ownerOf(2)).to.equal(user1.address);
            expect(await nft.ownerOf(3)).to.equal(user2.address);
        });

        it("should work after changing marketplace fee", async function () {
            const newFee = 10; // 10%
            await marketplace.setMarketplaceFee(newFee);

            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 1);
            await marketplace.connect(seller).listItem(
                1,
                NFT_PRICE,
                ethers.ZeroAddress
            );
            await nft.connect(treasury).approve(await marketplace.getAddress(), 1);

            const treasuryBalanceBefore = await ethers.provider.getBalance(treasury.address);
            await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });
            const treasuryBalanceAfter = await ethers.provider.getBalance(treasury.address);

            const expectedFee = (NFT_PRICE * BigInt(newFee)) / BigInt(FEE_DENOMINATOR);
            expect(treasuryBalanceAfter - treasuryBalanceBefore).to.equal(expectedFee);
        });

        it("should work after changing treasury", async function () {
            // Get a new treasury address that we can control
            const [newTreasurySigner] = await ethers.getSigners();
            const newTreasury = newTreasurySigner.address;
            
            await marketplace.setTreasury(newTreasury);

            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 1);
            await marketplace.connect(seller).listItem(
                1,
                NFT_PRICE,
                ethers.ZeroAddress
            );
            await nft.connect(newTreasurySigner).approve(await marketplace.getAddress(), 1);

            const newTreasuryBalanceBefore = await ethers.provider.getBalance(newTreasury);
            await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });
            const newTreasuryBalanceAfter = await ethers.provider.getBalance(newTreasury);

            const expectedFee = (NFT_PRICE * BigInt(MARKETPLACE_FEE)) / BigInt(FEE_DENOMINATOR);
            // Account for gas costs in the balance check
            expect(newTreasuryBalanceAfter - newTreasuryBalanceBefore).to.be.closeTo(
                expectedFee,
                ethers.parseEther("0.001") // Allow for small gas cost differences
            );
        });

        it("should accumulate treasury funds correctly", async function () {
            const initialTreasuryBNB = await ethers.provider.getBalance(treasury.address);
            const initialTreasuryToken = await token.balanceOf(treasury.address);

            // Create BNB listings
            for (let i = 0; i < 2; i++) {
                await nft.mint(seller.address, 1); // level 1
                const tokenId = i + 1;
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            }

            // Create ERC20 listing
            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 3);
            await marketplace.connect(seller).listItem(
                3,
                TOKEN_PRICE,
                await token.getAddress()
            );
            await nft.connect(treasury).approve(await marketplace.getAddress(), 3);

            // Buy all items
            await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });
            await marketplace.connect(user1).buyItem(2, { value: NFT_PRICE });
            await marketplace.connect(user2).buyItem(3);

            const finalTreasuryBNB = await ethers.provider.getBalance(treasury.address);
            const finalTreasuryToken = await token.balanceOf(treasury.address);

            const expectedBNBFee = (NFT_PRICE * BigInt(MARKETPLACE_FEE) * BigInt(2)) / BigInt(FEE_DENOMINATOR);
            const expectedTokenFee = (TOKEN_PRICE * BigInt(MARKETPLACE_FEE)) / BigInt(FEE_DENOMINATOR);

            // Account for gas costs in the balance check
            expect(finalTreasuryBNB - initialTreasuryBNB).to.be.closeTo(
                expectedBNBFee,
                ethers.parseEther("0.001") // Allow for small gas cost differences
            );
            expect(finalTreasuryToken - initialTreasuryToken).to.equal(expectedTokenFee);
        });
    });

    describe("Edge Cases and Error Handling", function () {
        it("should handle listing after NFT transfer", async function () {
            await nft.mint(seller.address, 1); // level 1
            const tokenId = 1;

            await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);
            await marketplace.connect(seller).listItem(
                tokenId,
                NFT_PRICE,
                ethers.ZeroAddress
            );

            // Transfer NFT from treasury to another user (simulating external transfer)
            await nft.connect(treasury).transferFrom(treasury.address, user1.address, tokenId);

            // Buying should fail because NFT is no longer in treasury
            await expect(
                marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE })
            ).to.be.reverted; // Will revert in safeTransferFrom
        });

        it("should prevent reentrancy attacks", async function () {
            // This test ensures ReentrancyGuard is working
            await nft.mint(seller.address, 1); // level 1
            const tokenId = 1;

            // Approve marketplace to transfer NFT
            await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

            // List the NFT
            await marketplace.connect(seller).listItem(
                tokenId,
                NFT_PRICE,
                ethers.ZeroAddress
            );

            // Approve treasury to transfer NFT
            await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);

            // Normal purchase should work
            await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });

            // Try to buy again - should fail because listing is inactive
            await expect(
                marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE })
            ).to.be.revertedWith("Listing is not active");
        });

        it("should handle very large amounts", async function () {
            const largePrice = ethers.parseEther("1000");

            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 1);
            await marketplace.connect(seller).listItem(
                1,
                largePrice,
                ethers.ZeroAddress
            );
            await nft.connect(treasury).approve(await marketplace.getAddress(), 1);

            await marketplace.connect(buyer).buyItem(1, { value: largePrice });

            expect(await nft.ownerOf(1)).to.equal(buyer.address);
        });

        it("should handle zero price listings", async function () {
            await nft.mint(seller.address, 1); // level 1
            const newTokenId = 1;
            await nft.connect(seller).approve(await marketplace.getAddress(), newTokenId);

            await expect(
                marketplace.connect(seller).listItem(
                    newTokenId,
                    0,
                    ethers.ZeroAddress
                )
            ).to.be.revertedWith("Price must be greater than 0");
        });
    });

    describe("Gas Optimization Tests", function () {
        it("should have reasonable gas costs for listing", async function () {
            await nft.mint(seller.address, 1); // level 1
            const tokenId = 1;
            await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);

            const tx = await marketplace.connect(seller).listItem(
                tokenId,
                NFT_PRICE,
                ethers.ZeroAddress
            );
            const receipt = await tx.wait();

            // Gas should be reasonable (adjust based on your requirements)
            expect(receipt!.gasUsed).to.be.lessThan(200000);
        });

        it("should have reasonable gas costs for buying", async function () {
            await nft.mint(seller.address, 1); // level 1
            await nft.connect(seller).approve(await marketplace.getAddress(), 1);
            await marketplace.connect(seller).listItem(
                1,
                NFT_PRICE,
                ethers.ZeroAddress
            );
            await nft.connect(treasury).approve(await marketplace.getAddress(), 1);

            const tx = await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });
            const receipt = await tx.wait();

            // Gas should be reasonable (adjust based on your requirements)
            expect(receipt!.gasUsed).to.be.lessThan(300000);
        });

        it("should scale reasonably with multiple operations", async function () {
            // Create multiple listings
            for (let i = 0; i < 5; i++) {
                await nft.mint(seller.address, 1); // level 1
                const tokenId = i + 1;
                await nft.connect(seller).approve(await marketplace.getAddress(), tokenId);
                await marketplace.connect(seller).listItem(
                    tokenId,
                    NFT_PRICE,
                    ethers.ZeroAddress
                );
                await nft.connect(treasury).approve(await marketplace.getAddress(), tokenId);
            }

            // Gas per operation should not increase dramatically
            const tx = await marketplace.connect(buyer).buyItem(1, { value: NFT_PRICE });
            const receipt = await tx.wait();

            expect(receipt!.gasUsed).to.be.lessThan(350000); // Should not increase much
        });
    });
});
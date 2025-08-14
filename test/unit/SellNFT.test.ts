import { expect } from "chai";
import { ethers } from "hardhat";

describe("SellNFT", function () {
    let sellNFT: any;
    let nft: any;
    let token: any;
    let owner: any;
    let treasury: any;
    let user1: any;
    let user2: any;
    let user3: any;

    const NFT_NAME = "BNW NFT";
    const NFT_SYMBOL = "BNW";
    const MAX_LEVEL = 4;
    const BASE_URI = "https://gray-intermediate-canid-418.mypinata.cloud/ipfs/";

    const TOKEN_NAME = "BNW Token";
    const TOKEN_SYMBOL = "BNW";
    const INITIAL_SUPPLY = ethers.parseEther("1000000");

    const PRICE_BNB = ethers.parseEther("0.00001"); // 0.1 BNB
    const PRICE_TOKEN = ethers.parseEther("100"); // 100 tokens
    const RARITY_RATES = [60, 85, 97, 100];
    const MAX_RARITY_RATE = 100;

    // Add these constants for Token deployment
    const BUY_FEE = 0;
    const SELL_FEE = 0;
    const FEE_END_TIME = 0;
    const MAX_SUPPLY = ethers.parseEther("1000000000"); // 1B max supply

    beforeEach(async () => {
        [owner, treasury, user1, user2, user3] = await ethers.getSigners();

        // Deploy NFT contract
        const NFTFactory = await ethers.getContractFactory("NFT");
        nft = await NFTFactory.deploy(NFT_NAME, NFT_SYMBOL, MAX_LEVEL, BASE_URI);
        await nft.waitForDeployment();

        // Deploy Token contract with all required parameters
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

        // Deploy SellNFT contract
        const SellNFTFactory = await ethers.getContractFactory("SellNFT");
        sellNFT = await SellNFTFactory.deploy(
            await nft.getAddress(),
            treasury.address,
            PRICE_BNB,
            PRICE_TOKEN,
            await token.getAddress(),
            RARITY_RATES,
            MAX_RARITY_RATE
        );
        await sellNFT.waitForDeployment();

        // Set SellNFT as minter for NFT contract
        await nft.setMinter(await sellNFT.getAddress(), true);

        // Transfer some tokens to users for testing
        await token.transfer(user1.address, ethers.parseEther("10000"));
        await token.transfer(user2.address, ethers.parseEther("10000"));
        await token.transfer(user3.address, ethers.parseEther("10000"));
    });

    describe("Deployment", function () {
        it("should set the correct initial values", async function () {
            expect(await sellNFT.nft()).to.equal(await nft.getAddress());
            expect(await sellNFT.treasury()).to.equal(treasury.address);
            expect(await sellNFT.priceBNB()).to.equal(PRICE_BNB);
            expect(await sellNFT.priceToken()).to.equal(PRICE_TOKEN);
            expect(await sellNFT.token()).to.equal(await token.getAddress());
            expect(await sellNFT.maxRarityRate()).to.equal(MAX_RARITY_RATE);
        });

        it("should set the correct rarity rates", async function () {
            for (let i = 0; i < RARITY_RATES.length; i++) {
                expect(await sellNFT.rarityRates(i + 1)).to.equal(RARITY_RATES[i]);
            }
        });

        it("should set owner correctly", async function () {
            expect(await sellNFT.owner()).to.equal(owner.address);
        });

        it("should revert if max rarity rate is 0", async function () {
            const SellNFTFactory = await ethers.getContractFactory("SellNFT");

            await expect(
                SellNFTFactory.deploy(
                    await nft.getAddress(),
                    treasury.address,
                    PRICE_BNB,
                    PRICE_TOKEN,
                    await token.getAddress(),
                    RARITY_RATES,
                    0 // Invalid max rarity rate
                )
            ).to.be.revertedWith("Max rarity rate must be greater than 0 and rarity rates length must be greater than 0");
        });

        it("should revert if rarity rates array is empty", async function () {
            const SellNFTFactory = await ethers.getContractFactory("SellNFT");

            await expect(
                SellNFTFactory.deploy(
                    await nft.getAddress(),
                    treasury.address,
                    PRICE_BNB,
                    PRICE_TOKEN,
                    await token.getAddress(),
                    [], // Empty rarity rates
                    MAX_RARITY_RATE
                )
            ).to.be.revertedWith("Max rarity rate must be greater than 0 and rarity rates length must be greater than 0");
        });

        it("should revert if rarity rates length doesn't match NFT max level", async function () {
            const SellNFTFactory = await ethers.getContractFactory("SellNFT");
            const wrongRarityRates = [1000, 3000]; // Only 2 levels instead of 4

            await expect(
                SellNFTFactory.deploy(
                    await nft.getAddress(),
                    treasury.address,
                    PRICE_BNB,
                    PRICE_TOKEN,
                    await token.getAddress(),
                    wrongRarityRates,
                    MAX_RARITY_RATE
                )
            ).to.be.revertedWith("Rarity rates length wrong");
        });
    });

    describe("Owner Functions", function () {
        describe("setNFT", function () {
            it("should allow owner to set NFT address", async function () {
                const newNFTAddress = user1.address; // Using user address as dummy

                const tx = await sellNFT.setNFT(newNFTAddress);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetNFT")
                    .withArgs(newNFTAddress, block!.timestamp);

                expect(await sellNFT.nft()).to.equal(newNFTAddress);
            });

            it("should revert if non-owner tries to set NFT", async function () {
                await expect(
                    sellNFT.connect(user1).setNFT(user1.address)
                ).to.be.reverted;
            });
        });

        describe("setTreasury", function () {
            it("should allow owner to set treasury address", async function () {
                const newTreasury = user1.address;

                const tx = await sellNFT.setTreasury(newTreasury);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetTreasury")
                    .withArgs(newTreasury, block!.timestamp);

                expect(await sellNFT.treasury()).to.equal(newTreasury);
            });

            it("should revert if non-owner tries to set treasury", async function () {
                await expect(
                    sellNFT.connect(user1).setTreasury(user1.address)
                ).to.be.reverted;
            });
        });

        describe("setPriceBNB", function () {
            it("should allow owner to set BNB price", async function () {
                const newPrice = ethers.parseEther("0.2");

                const tx = await sellNFT.setPriceBNB(newPrice);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetPrice")
                    .withArgs(newPrice, "bnb", block!.timestamp);

                expect(await sellNFT.priceBNB()).to.equal(newPrice);
            });

            it("should allow setting BNB price to 0", async function () {
                await sellNFT.setPriceBNB(0);
                expect(await sellNFT.priceBNB()).to.equal(0);
            });

            it("should revert if non-owner tries to set BNB price", async function () {
                await expect(
                    sellNFT.connect(user1).setPriceBNB(ethers.parseEther("0.2"))
                ).to.be.reverted;
            });
        });

        describe("setPriceToken", function () {
            it("should allow owner to set token price", async function () {
                const newPrice = ethers.parseEther("200");

                const tx = await sellNFT.setPriceToken(newPrice);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetPrice")
                    .withArgs(newPrice, "token", block!.timestamp);

                expect(await sellNFT.priceToken()).to.equal(newPrice);
            });

            it("should allow setting token price to 0", async function () {
                await sellNFT.setPriceToken(0);
                expect(await sellNFT.priceToken()).to.equal(0);
            });

            it("should revert if non-owner tries to set token price", async function () {
                await expect(
                    sellNFT.connect(user1).setPriceToken(ethers.parseEther("200"))
                ).to.be.reverted;
            });
        });

        describe("setToken", function () {
            it("should allow owner to set token address", async function () {
                const newTokenAddress = user1.address;

                const tx = await sellNFT.setToken(newTokenAddress);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetToken")
                    .withArgs(newTokenAddress, block!.timestamp);

                expect(await sellNFT.token()).to.equal(newTokenAddress);
            });

            it("should allow setting token to zero address", async function () {
                await sellNFT.setToken(ethers.ZeroAddress);
                expect(await sellNFT.token()).to.equal(ethers.ZeroAddress);
            });

            it("should revert if non-owner tries to set token", async function () {
                await expect(
                    sellNFT.connect(user1).setToken(user1.address)
                ).to.be.reverted;
            });
        });

        describe("setRarityRate", function () {
            it("should allow owner to set rarity rate for specific level", async function () {
                const level = 2;
                const newRate = 25;

                const tx = await sellNFT.setRarityRate(level, newRate);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetRarityRate")
                    .withArgs(level, newRate, block!.timestamp);

                expect(await sellNFT.rarityRates(level)).to.equal(newRate);
            });

            it("should allow setting rarity rate to 0", async function () {
                await sellNFT.setRarityRate(1, 0);
                expect(await sellNFT.rarityRates(1)).to.equal(0);
            });

            it("should allow setting rarity rate for non-existent level", async function () {
                const level = 10;
                const rate = 50;

                await sellNFT.setRarityRate(level, rate);
                expect(await sellNFT.rarityRates(level)).to.equal(rate);
            });

            it("should revert if non-owner tries to set rarity rate", async function () {
                await expect(
                    sellNFT.connect(user1).setRarityRate(1, 2000)
                ).to.be.reverted;
            });
        });

        describe("setMaxRarityRate", function () {
            it("should allow owner to set max rarity rate", async function () {
                const newMaxRate = 20000;

                const tx = await sellNFT.setMaxRarityRate(newMaxRate);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                await expect(tx)
                    .to.emit(sellNFT, "SetMaxRarityRate")
                    .withArgs(newMaxRate, block!.timestamp);

                expect(await sellNFT.maxRarityRate()).to.equal(newMaxRate);
            });

            it("should revert if trying to set max rarity rate to 0", async function () {
                await expect(
                    sellNFT.setMaxRarityRate(0)
                ).to.be.revertedWith("Total rarity rate must be greater than 0");
            });

            it("should revert if non-owner tries to set max rarity rate", async function () {
                await expect(
                    sellNFT.connect(user1).setMaxRarityRate(20000)
                ).to.be.reverted;
            });
        });
    });

    describe("Buy Functions", function () {
        describe("buyWithBNB", function () {
            it("should allow user to buy single NFT with BNB", async function () {
                const amount = 1;
                const totalPrice = PRICE_BNB * BigInt(amount);
                const initialTreasuryBalance = await ethers.provider.getBalance(treasury.address);

                const tx = await sellNFT.connect(user1).buyWithBNB(amount, { value: totalPrice });
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                // Check event emission
                await expect(tx)
                    .to.emit(sellNFT, "Buy")
                    .withArgs(PRICE_BNB, "bnb", block!.timestamp);

                // Check NFT was minted to user
                expect(await nft.balanceOf(user1.address)).to.equal(amount);
                expect(await nft.ownerOf(1)).to.equal(user1.address);

                // Check treasury received payment
                const finalTreasuryBalance = await ethers.provider.getBalance(treasury.address);
                expect(finalTreasuryBalance - initialTreasuryBalance).to.equal(totalPrice);

                // Check NFT has a valid level
                const tokenLevel = await nft.level(1);
                expect(tokenLevel).to.be.gte(1);
                expect(tokenLevel).to.be.lte(MAX_LEVEL);
            });

            it("should allow user to buy multiple NFTs with BNB", async function () {
                const amount = 3;
                const totalPrice = PRICE_BNB * BigInt(amount);

                const tx = await sellNFT.connect(user1).buyWithBNB(amount, { value: totalPrice });

                // Check multiple NFTs were minted
                expect(await nft.balanceOf(user1.address)).to.equal(amount);

                // Check all tokens have valid levels
                for (let i = 1; i <= amount; i++) {
                    expect(await nft.ownerOf(i)).to.equal(user1.address);
                    const tokenLevel = await nft.level(i);
                    expect(tokenLevel).to.be.gte(1);
                    expect(tokenLevel).to.be.lte(MAX_LEVEL);
                }
            });

            it("should revert if sent BNB amount is incorrect", async function () {
                const amount = 2;
                const correctPrice = PRICE_BNB * BigInt(amount);
                const incorrectPrice = correctPrice + ethers.parseEther("0.01");

                await expect(
                    sellNFT.connect(user1).buyWithBNB(amount, { value: incorrectPrice })
                ).to.be.revertedWith("Amount Wrong");
            });

            it("should revert if sent BNB amount is less than required", async function () {
                const amount = 1;
                const correctPrice = PRICE_BNB;
                const insufficientPrice = correctPrice - ethers.parseEther("0.000001");

                await expect(
                    sellNFT.connect(user1).buyWithBNB(amount, { value: insufficientPrice })
                ).to.be.revertedWith("Amount Wrong");
            });

            it("should work with 0 BNB price", async function () {
                await sellNFT.setPriceBNB(0);

                const tx = await sellNFT.connect(user1).buyWithBNB(1, { value: 0 });

                expect(await nft.balanceOf(user1.address)).to.equal(1);
            });

            it("should handle large amounts", async function () {
                const amount = 10;
                const totalPrice = PRICE_BNB * BigInt(amount);

                const tx = await sellNFT.connect(user1).buyWithBNB(amount, { value: totalPrice });

                expect(await nft.balanceOf(user1.address)).to.equal(amount);
            });

            it("should fail if treasury transfer fails", async function () {
                // Set treasury to a contract that rejects payments
                const RejectingContract = await ethers.getContractFactory("RejectingContract");
                const rejectingContract = await RejectingContract.deploy();
                await rejectingContract.waitForDeployment();

                await sellNFT.setTreasury(await rejectingContract.getAddress());

                await expect(
                    sellNFT.connect(user1).buyWithBNB(1, { value: PRICE_BNB })
                ).to.be.revertedWith("Transfer failed.");
            });
        });

        describe("buyWithToken", function () {
            beforeEach(async function () {
                // Approve SellNFT contract to spend user tokens
                await token.connect(user1).approve(await sellNFT.getAddress(), ethers.parseEther("100000"));
                await token.connect(user2).approve(await sellNFT.getAddress(), ethers.parseEther("100000"));
            });

            it("should allow user to buy single NFT with tokens", async function () {
                const amount = 1;
                const totalPrice = PRICE_TOKEN * BigInt(amount);
                const initialUserBalance = await token.balanceOf(user1.address);
                const initialTreasuryBalance = await token.balanceOf(treasury.address);

                const tx = await sellNFT.connect(user1).buyWithToken(amount);
                const receipt = await tx.wait();
                const block = await ethers.provider.getBlock(receipt!.blockNumber);

                // Check event emission
                await expect(tx)
                    .to.emit(sellNFT, "Buy")
                    .withArgs(PRICE_TOKEN, "token", block!.timestamp);

                // Check NFT was minted to user
                expect(await nft.balanceOf(user1.address)).to.equal(amount);
                expect(await nft.ownerOf(1)).to.equal(user1.address);

                // Check token transfer
                expect(await token.balanceOf(user1.address)).to.equal(initialUserBalance - totalPrice);
                expect(await token.balanceOf(treasury.address)).to.equal(initialTreasuryBalance + totalPrice);

                // Check NFT has a valid level
                const tokenLevel = await nft.level(1);
                expect(tokenLevel).to.be.gte(1);
                expect(tokenLevel).to.be.lte(MAX_LEVEL);
            });

            it("should allow user to buy multiple NFTs with tokens", async function () {
                const amount = 5;
                const totalPrice = PRICE_TOKEN * BigInt(amount);
                const initialUserBalance = await token.balanceOf(user1.address);

                const tx = await sellNFT.connect(user1).buyWithToken(amount);

                // Check multiple NFTs were minted
                expect(await nft.balanceOf(user1.address)).to.equal(amount);
                expect(await token.balanceOf(user1.address)).to.equal(initialUserBalance - totalPrice);

                // Check all tokens have valid levels
                for (let i = 1; i <= amount; i++) {
                    expect(await nft.ownerOf(i)).to.equal(user1.address);
                    const tokenLevel = await nft.level(i);
                    expect(tokenLevel).to.be.gte(1);
                    expect(tokenLevel).to.be.lte(MAX_LEVEL);
                }
            });

            it("should revert if token is not set", async function () {
                await sellNFT.setToken(ethers.ZeroAddress);

                await expect(
                    sellNFT.connect(user1).buyWithToken(1)
                ).to.be.revertedWith("Token not set");
            });

            it("should revert if user has insufficient token balance", async function () {
                const userBalance = await token.balanceOf(user1.address);
                const requiredAmount = userBalance + ethers.parseEther("1");
                const amount = Number(requiredAmount / PRICE_TOKEN) + 1;

                await expect(
                    sellNFT.connect(user1).buyWithToken(amount)
                ).to.be.reverted; // ERC20 insufficient balance
            });

            it("should revert if user has insufficient allowance", async function () {
                await token.connect(user1).approve(await sellNFT.getAddress(), 0);

                await expect(
                    sellNFT.connect(user1).buyWithToken(1)
                ).to.be.reverted; // ERC20 insufficient allowance
            });

            it("should work with 0 token price", async function () {
                await sellNFT.setPriceToken(0);

                const tx = await sellNFT.connect(user1).buyWithToken(1);

                expect(await nft.balanceOf(user1.address)).to.equal(1);
            });

            it("should handle large amounts", async function () {
                const amount = 10;
                const totalPrice = PRICE_TOKEN * BigInt(amount);
                const initialUserBalance = await token.balanceOf(user1.address);

                const tx = await sellNFT.connect(user1).buyWithToken(amount);

                expect(await nft.balanceOf(user1.address)).to.equal(amount);
                expect(await token.balanceOf(user1.address)).to.equal(initialUserBalance - totalPrice);
            });
        });
    });

    describe("Random Level Generation", function () {
        beforeEach(async function () {
            await token.connect(user1).approve(await sellNFT.getAddress(), ethers.parseEther("100000"));
        });

        it("should generate levels within valid range", async function () {
            const amount = 20;

            await sellNFT.connect(user1).buyWithToken(amount);

            // Check all generated levels are valid
            for (let i = 1; i <= amount; i++) {
                const level = await nft.level(i);
                expect(level).to.be.gte(1);
                expect(level).to.be.lte(MAX_LEVEL);
            }
        });

        it("should generate different levels over multiple purchases", async function () {
            const totalPurchases = 50;
            const levelsGenerated = new Set();

            // Make multiple small purchases to get variety
            for (let i = 0; i < totalPurchases; i++) {
                await sellNFT.connect(user1).buyWithToken(1);
                const tokenId = i + 1;
                const level = await nft.level(tokenId);
                levelsGenerated.add(Number(level));
            }

            // Should generate at least 2 different levels with 50 purchases
            expect(levelsGenerated.size).to.be.gte(2);
        });

        it("should respect rarity rates distribution", async function () {
            // This test checks the general distribution, not exact probabilities
            const totalPurchases = 100;
            const levelCounts = [0, 0, 0, 0, 0]; // Index 0 unused, 1-4 for levels

            for (let i = 0; i < totalPurchases; i++) {
                await sellNFT.connect(user1).buyWithToken(1);
                const tokenId = i + 1;
                const level = await nft.level(tokenId);
                levelCounts[Number(level)]++;
            }

            // Level 1 should be most common (60% rate)
            // Level 4 should be least common (3% rate)
            expect(levelCounts[1]).to.be.gte(levelCounts[4]);
            expect(levelCounts[1]).to.be.gte(levelCounts[3]);
            expect(levelCounts[1]).to.be.gte(levelCounts[2]);
        });

        it("should handle edge case where all rarity rates are equal", async function () {
            // Set all rarity rates to same value (cumulative)
            const equalRate1 = 25;
            const equalRate2 = 50;
            const equalRate3 = 75;
            const equalRate4 = 100;
            await sellNFT.setRarityRate(1, equalRate1);
            await sellNFT.setRarityRate(2, equalRate2);
            await sellNFT.setRarityRate(3, equalRate3);
            await sellNFT.setRarityRate(4, equalRate4);

            await sellNFT.connect(user1).buyWithToken(10);

            // All levels should still be valid
            for (let i = 1; i <= 10; i++) {
                const level = await nft.level(i);
                expect(level).to.be.gte(1);
                expect(level).to.be.lte(MAX_LEVEL);
            }
        });

        it("should default to level 1 if no rarity rate matches", async function () {
            // Set all rarity rates to 0 (impossible to match)
            for (let i = 1; i <= MAX_LEVEL; i++) {
                await sellNFT.setRarityRate(i, 0);
            }

            await sellNFT.connect(user1).buyWithToken(3);

            // All should default to level 1
            for (let i = 1; i <= 3; i++) {
                const level = await nft.level(i);
                expect(level).to.equal(1);
            }
        });
    });

    describe("Integration Tests", function () {
        beforeEach(async function () {
            await token.connect(user1).approve(await sellNFT.getAddress(), ethers.parseEther("100000"));
            await token.connect(user2).approve(await sellNFT.getAddress(), ethers.parseEther("100000"));
        });

        it("should handle mixed BNB and token purchases", async function () {
            // Buy with BNB
            await sellNFT.connect(user1).buyWithBNB(2, { value: PRICE_BNB * BigInt(2) });

            // Buy with tokens
            await sellNFT.connect(user1).buyWithToken(3);

            expect(await nft.balanceOf(user1.address)).to.equal(5);
        });

        it("should handle multiple users buying simultaneously", async function () {
            // Multiple users buy
            await sellNFT.connect(user1).buyWithBNB(2, { value: PRICE_BNB * BigInt(2) });
            await sellNFT.connect(user2).buyWithToken(3);
            await sellNFT.connect(user3).buyWithBNB(1, { value: PRICE_BNB });

            expect(await nft.balanceOf(user1.address)).to.equal(2);
            expect(await nft.balanceOf(user2.address)).to.equal(3);
            expect(await nft.balanceOf(user3.address)).to.equal(1);
            expect(await nft.currentIndex()).to.equal(7); // 6 NFTs minted + 1
        });

        it("should work after changing prices", async function () {
            const newBNBPrice = ethers.parseEther("0.05");
            const newTokenPrice = ethers.parseEther("50");

            await sellNFT.setPriceBNB(newBNBPrice);
            await sellNFT.setPriceToken(newTokenPrice);

            await sellNFT.connect(user1).buyWithBNB(1, { value: newBNBPrice });
            await sellNFT.connect(user2).buyWithToken(1);

            expect(await nft.balanceOf(user1.address)).to.equal(1);
            expect(await nft.balanceOf(user2.address)).to.equal(1);
        });

        it("should work after changing rarity rates", async function () {
            // Change rarity rates to heavily favor level 1 (90% chance)
            await sellNFT.setRarityRate(1, 90);
            await sellNFT.setRarityRate(2, 95);
            await sellNFT.setRarityRate(3, 98);
            await sellNFT.setRarityRate(4, 100);

            await sellNFT.connect(user1).buyWithToken(10);

            // Most should be level 1 (90% chance)
            let level1Count = 0;
            for (let i = 1; i <= 10; i++) {
                const level = await nft.level(i);
                if (level === BigInt(1)) level1Count++;
            }

            expect(level1Count).to.be.gte(7); // At least 70% should be level 1
        });

        it("should work after changing NFT contract", async function () {
            // Deploy new NFT contract
            const NFTFactory = await ethers.getContractFactory("NFT");
            const newNFT = await NFTFactory.deploy(NFT_NAME, NFT_SYMBOL, MAX_LEVEL, BASE_URI);
            await newNFT.waitForDeployment();

            // Set new NFT in SellNFT contract
            await sellNFT.setNFT(await newNFT.getAddress());

            // Set SellNFT as minter for new NFT
            await newNFT.setMinter(await sellNFT.getAddress(), true);

            // Buy should work with new NFT
            await sellNFT.connect(user1).buyWithToken(1);

            expect(await newNFT.balanceOf(user1.address)).to.equal(1);
            expect(await nft.balanceOf(user1.address)).to.equal(0); // Old NFT unchanged
        });

        it("should accumulate treasury funds correctly", async function () {
            const initialTreasuryBNB = await ethers.provider.getBalance(treasury.address);
            const initialTreasuryToken = await token.balanceOf(treasury.address);

            // Multiple purchases
            await sellNFT.connect(user1).buyWithBNB(3, { value: PRICE_BNB * BigInt(3) });
            await sellNFT.connect(user2).buyWithToken(2);
            await sellNFT.connect(user3).buyWithBNB(1, { value: PRICE_BNB });

            const finalTreasuryBNB = await ethers.provider.getBalance(treasury.address);
            const finalTreasuryToken = await token.balanceOf(treasury.address);

            expect(finalTreasuryBNB - initialTreasuryBNB).to.equal(PRICE_BNB * BigInt(4));
            expect(finalTreasuryToken - initialTreasuryToken).to.equal(PRICE_TOKEN * BigInt(2));
        });
    });

    describe("Edge Cases and Error Handling", function () {
        it("should handle zero amount purchases", async function () {
            await expect(
                sellNFT.connect(user1).buyWithBNB(0, { value: 0 })
            ).to.not.be.reverted;

            await expect(
                sellNFT.connect(user1).buyWithToken(0)
            ).to.not.be.reverted;

            expect(await nft.balanceOf(user1.address)).to.equal(0);
        });

        it("should handle very large amounts", async function () {
            // Give user more tokens
            await token.transfer(user1.address, ethers.parseEther("500000"));
            await token.connect(user1).approve(await sellNFT.getAddress(), ethers.parseEther("500000"));

            const largeAmount = 50;
            await sellNFT.connect(user1).buyWithToken(largeAmount);

            expect(await nft.balanceOf(user1.address)).to.equal(largeAmount);
        });

        it("should handle contract with no minter permission", async function () {
            // Remove minter permission
            await nft.setMinter(await sellNFT.getAddress(), false);

            await expect(
                sellNFT.connect(user1).buyWithBNB(1, { value: PRICE_BNB })
            ).to.be.reverted; // Should fail when trying to mint
        });

        it("should handle max level changes in NFT contract", async function () {
            // Change max level in NFT contract
            await nft.setMaxLevel(6);

            // Should still work but only generate levels 1-4 (original rarity rates)
            await token.connect(user1).approve(await sellNFT.getAddress(), ethers.parseEther("1000"));
            await sellNFT.connect(user1).buyWithToken(10);

            for (let i = 1; i <= 10; i++) {
                const level = await nft.level(i);
                expect(level).to.be.lte(6); // NFT allows up to 6
                expect(level).to.be.gte(1);
            }
        });
    });

    describe("Gas Optimization Tests", function () {
        beforeEach(async function () {
            await token.connect(user1).approve(await sellNFT.getAddress(), ethers.parseEther("100000"));
        });

        it("should have reasonable gas costs for single purchase", async function () {
            const tx = await sellNFT.connect(user1).buyWithToken(1);
            const receipt = await tx.wait();

            // Gas should be reasonable (less than 200k for single mint)
            expect(receipt!.gasUsed).to.be.lt(200000);
        });

        it("should scale reasonably with multiple purchases", async function () {
            const tx1 = await sellNFT.connect(user1).buyWithToken(1);
            const receipt1 = await tx1.wait();

            const tx5 = await sellNFT.connect(user1).buyWithToken(5);
            const receipt5 = await tx5.wait();

            // Gas per NFT should not increase dramatically
            const gasPerNFT1 = receipt1!.gasUsed;
            const gasPerNFT5 = receipt5!.gasUsed / BigInt(5);

            expect(gasPerNFT5).to.be.lt(gasPerNFT1 * BigInt(2)); // Should not double
        });
    });
}); 
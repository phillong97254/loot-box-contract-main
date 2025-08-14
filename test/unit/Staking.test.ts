import { expect } from "chai";
import { ethers } from "hardhat";

import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

describe("Staking Contract", function () {
    let staking: any;
    let nft: any;
    let token: any;
    let owner: any;
    let treasury: any;
    let user1: any;
    let user2: any;
    let user3: any;

    const LOCK_PERIOD = 86400; // 1 day in seconds
    const REWARD_RATE = 10; // 10% reward rate
    const DENOMINATOR = 100;
    const INITIAL_TOKEN_SUPPLY = ethers.parseEther("1000000");
    const MAX_NFT_LEVEL = 5;
    const MIN_STAKE_AMOUNT = ethers.parseEther("10"); // Minimum stake amount

    async function deployFixture() {
        const [owner, treasury, user1, user2, user3] = await ethers.getSigners();

        // Deploy NFT contract
        const NFT = await ethers.getContractFactory("NFT");
        const nft = await NFT.deploy("Test NFT", "TNFT", MAX_NFT_LEVEL, "https://test.com/");

        // Deploy Token contract
        const Token = await ethers.getContractFactory("Token");
        const token = await Token.deploy(
            "Test Token",
            "TTK",
            5, // buyFee
            5, // sellFee
            Math.floor(Date.now() / 1000) + 3600, // feeEndTime
            ethers.parseEther("10000000"), // maxSupply
            INITIAL_TOKEN_SUPPLY // initialSupply
        );

        // Deploy Staking contract
        const Staking = await ethers.getContractFactory("Staking");
        const staking = await Staking.deploy(
            await nft.getAddress(),
            await token.getAddress(),
            LOCK_PERIOD,
            await treasury.getAddress(),
            REWARD_RATE,
            MIN_STAKE_AMOUNT
        );

        // Setup initial state
        await nft.setMinter(await owner.getAddress(), true);
        await token.setMinter(await owner.getAddress(), true);

        // Mint tokens for testing
        await token.mint(await user1.getAddress(), ethers.parseEther("10000"));
        await token.mint(await user2.getAddress(), ethers.parseEther("10000"));
        await token.mint(await treasury.getAddress(), ethers.parseEther("100000"));

        // Mint NFTs for testing
        await nft.mint(await user1.getAddress(), 1); // tokenId 1, level 1
        await nft.mint(await user1.getAddress(), 3); // tokenId 2, level 3
        await nft.mint(await user2.getAddress(), 5); // tokenId 3, level 5

        return { staking, nft, token, owner, treasury, user1, user2, user3 };
    }

    beforeEach(async function () {
        ({ staking, nft, token, owner, treasury, user1, user2, user3 } = await loadFixture(deployFixture));
    });

    describe("Deployment", function () {
        it("Should set the correct initial values", async function () {
            expect(await staking.nft()).to.equal(await nft.getAddress());
            expect(await staking.token()).to.equal(await token.getAddress());
            expect(await staking.lockPeriod()).to.equal(LOCK_PERIOD);
            expect(await staking.treasury()).to.equal(await treasury.getAddress());
            expect(await staking.rewardRate()).to.equal(REWARD_RATE);
            expect(await staking.minStakeAmount()).to.equal(MIN_STAKE_AMOUNT);
            expect(await staking.denominator()).to.equal(DENOMINATOR);
            expect(await staking.totalUsers()).to.equal(0);
            expect(await staking.totalStakedNFT()).to.equal(0);
            expect(await staking.totalStakedToken()).to.equal(0);
        });

        it("Should set owner correctly", async function () {
            expect(await staking.owner()).to.equal(await owner.getAddress());
        });
    });

    describe("Setter Functions", function () {
        describe("setRewardRate", function () {
            it("Should allow owner to set reward rate", async function () {
                const newRewardRate = 15;
                await expect(staking.setRewardRate(newRewardRate))
                    .to.emit(staking, "SetRewardRate");

                expect(await staking.rewardRate()).to.equal(newRewardRate);
            });

            it("Should revert if non-owner tries to set reward rate", async function () {
                await expect(
                    staking.connect(user1).setRewardRate(15)
                ).to.be.reverted;
            });
        });

        describe("setMinStakeAmount", function () {
            it("Should allow owner to set minimum stake amount", async function () {
                const newMinAmount = ethers.parseEther("50");
                await expect(staking.setMinStakeAmount(newMinAmount))
                    .to.emit(staking, "SetMinStakeAmount");

                expect(await staking.minStakeAmount()).to.equal(newMinAmount);
            });

            it("Should revert if non-owner tries to set min stake amount", async function () {
                await expect(
                    staking.connect(user1).setMinStakeAmount(ethers.parseEther("50"))
                ).to.be.reverted;
            });
        });

        describe("setRewardRateMultiplierByNFT", function () {
            it("Should allow owner to set reward rate multiplier for valid levels", async function () {
                const multiplier = 150;
                const level = 3;

                await expect(staking.setRewardRateMultiplierByNFT(multiplier, level))
                    .to.emit(staking, "SetRewardRateMultiplierByNFT")
                    .withArgs(level, multiplier, await time.latest() + 1);

                expect(await staking.rewardRateMultiplierByNFT(level)).to.equal(multiplier);
            });

            it("Should revert for invalid level (0)", async function () {
                await expect(
                    staking.setRewardRateMultiplierByNFT(150, 0)
                ).to.be.revertedWith("Level invalid");
            });

            it("Should revert for level exceeding maxLevel", async function () {
                await expect(
                    staking.setRewardRateMultiplierByNFT(150, MAX_NFT_LEVEL + 1)
                ).to.be.revertedWith("Level invalid");
            });
        });

        describe("setNftLimitUsage", function () {
            it("Should allow owner to set NFT limit usage for valid levels", async function () {
                const limitUsage = 10;
                const level = 3;

                await expect(staking.setNftLimitUsage(limitUsage, level))
                    .to.emit(staking, "SetNftLimitUsage")
                    .withArgs(level, limitUsage, await time.latest() + 1);

                expect(await staking.nftLimitUsage(level)).to.equal(limitUsage);
            });
        });
    });

    describe("Stake Function", function () {
        const stakeAmount = ethers.parseEther("1000");

        beforeEach(async function () {
            // Set NFT limit usage to allow staking
            await staking.setNftLimitUsage(5, 1); // tokenId 1 has level 1
            await staking.setNftLimitUsage(5, 3); // tokenId 2 has level 3
            await staking.setNftLimitUsage(5, 5); // tokenId 3 has level 5

            // Approve tokens and NFTs
            await token.connect(user1).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await token.connect(user2).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await nft.connect(user1).approve(await staking.getAddress(), 1);
            await nft.connect(user1).approve(await staking.getAddress(), 2);
            await nft.connect(user2).approve(await staking.getAddress(), 3);
            
            // Approve treasury to transfer back (needed for unstaking tests)
            await token.connect(treasury).approve(await staking.getAddress(), ethers.parseEther("100000"));
            await nft.connect(treasury).setApprovalForAll(await staking.getAddress(), true);
        });

        describe("Successful Staking", function () {
            it("Should allow user to stake tokens only (tokenId = 0)", async function () {
                const tokenId = 0;
                const initialTotalUsers = await staking.totalUsers();
                const initialTotalStakedNFT = await staking.totalStakedNFT();
                const initialTotalStakedToken = await staking.totalStakedToken();

                await expect(staking.connect(user1).stake(stakeAmount, tokenId))
                    .to.emit(staking, "Stake")
                    .withArgs(await user1.getAddress(), tokenId, stakeAmount);

                // Check user state - no NFT staked
                expect(await staking.nftStaked(await user1.getAddress())).to.equal(0);
                expect(await staking.tokenStaked(await user1.getAddress())).to.equal(stakeAmount);
                expect(await staking.stakedAt(await user1.getAddress())).to.be.gt(0);

                // Check global state
                expect(await staking.totalUsers()).to.equal(initialTotalUsers + BigInt(1));
                expect(await staking.totalStakedNFT()).to.equal(initialTotalStakedNFT); // No change in NFT count
                expect(await staking.totalStakedToken()).to.equal(initialTotalStakedToken + stakeAmount);

                // NFT usage should not be incremented for tokenId 0
                expect(await staking.nftUsage(0)).to.equal(0);
            });

            it("Should allow user to stake tokens with NFT for higher rewards", async function () {
                const tokenId = 1;
                const initialTotalUsers = await staking.totalUsers();
                const initialTotalStakedNFT = await staking.totalStakedNFT();
                const initialTotalStakedToken = await staking.totalStakedToken();

                await expect(staking.connect(user1).stake(stakeAmount, tokenId))
                    .to.emit(staking, "Stake")
                    .withArgs(await user1.getAddress(), tokenId, stakeAmount);

                // Check user state - both NFT and tokens staked
                expect(await staking.nftStaked(await user1.getAddress())).to.equal(tokenId);
                expect(await staking.tokenStaked(await user1.getAddress())).to.equal(stakeAmount);
                expect(await staking.stakedAt(await user1.getAddress())).to.be.gt(0);

                // Check global state
                expect(await staking.totalUsers()).to.equal(initialTotalUsers + BigInt(1));
                expect(await staking.totalStakedNFT()).to.equal(initialTotalStakedNFT + BigInt(1));
                expect(await staking.totalStakedToken()).to.equal(initialTotalStakedToken + stakeAmount);

                // Check NFT usage and transfer
                expect(await staking.nftUsage(tokenId)).to.equal(1);
                expect(await nft.ownerOf(tokenId)).to.equal(await treasury.getAddress());
            });

            it("Should handle minimum stake amount correctly", async function () {
                await expect(staking.connect(user1).stake(MIN_STAKE_AMOUNT, 1)).to.not.be.reverted;
                expect(await staking.tokenStaked(await user1.getAddress())).to.equal(MIN_STAKE_AMOUNT);
            });
        });

        describe("Failed Staking", function () {
            it("Should revert if stake amount is less than minimum", async function () {
                const belowMinAmount = MIN_STAKE_AMOUNT - BigInt(1);
                
                await expect(
                    staking.connect(user1).stake(belowMinAmount, 1)
                ).to.be.revertedWith("Amount invalid");
            });

            it("Should revert if user is already staking", async function () {
                await staking.connect(user1).stake(stakeAmount, 1);
                
                await expect(
                    staking.connect(user1).stake(stakeAmount, 0)
                ).to.be.revertedWith("user is staking");
            });

            it("Should revert for invalid token ID when using NFT", async function () {
                const invalidTokenId = 999;
                
                await expect(
                    staking.connect(user1).stake(stakeAmount, invalidTokenId)
                ).to.be.revertedWith("Token ID invalid");
            });

            it("Should revert if NFT limit is reached", async function () {
                await staking.setNftLimitUsage(1, 1); // Set limit to 1 for level 1
                
                await staking.connect(user1).stake(stakeAmount, 1);
                await staking.connect(user1).unstake();
                
                // Re-approve NFT after unstaking
                await nft.connect(user1).approve(await staking.getAddress(), 1);
                
                await expect(
                    staking.connect(user1).stake(stakeAmount, 1)
                ).to.be.revertedWith("NFT limit reached");
            });
        });
    });

    describe("Unstake Function", function () {
        const stakeAmount = ethers.parseEther("1000");

        beforeEach(async function () {
            // Setup for staking
            await staking.setNftLimitUsage(5, 1);
            await staking.setNftLimitUsage(5, 3);
            await staking.setNftLimitUsage(5, 5);

            // Set reward rate multipliers
            await staking.setRewardRateMultiplierByNFT(150, 1); // 1.5x multiplier for level 1
            await staking.setRewardRateMultiplierByNFT(200, 3); // 2x multiplier for level 3
            await staking.setRewardRateMultiplierByNFT(250, 5); // 2.5x multiplier for level 5

            await token.connect(user1).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await token.connect(user2).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await nft.connect(user1).approve(await staking.getAddress(), 1);
            await nft.connect(user1).approve(await staking.getAddress(), 2);
            await nft.connect(user2).approve(await staking.getAddress(), 3);

            // Approve treasury to transfer back
            await token.connect(treasury).approve(await staking.getAddress(), ethers.parseEther("100000"));
            await nft.connect(treasury).setApprovalForAll(await staking.getAddress(), true);
        });

        describe("Successful Unstaking", function () {
            it("Should allow unstaking tokens only (no NFT) before lock period", async function () {
                await staking.connect(user1).stake(stakeAmount, 0); // No NFT

                const initialBalance = await token.balanceOf(await user1.getAddress());

                await expect(staking.connect(user1).unstake())
                    .to.emit(staking, "Unstake")
                    .withArgs(await user1.getAddress(), 0);

                // Check user gets back only staked amount (no reward before lock period)
                expect(await token.balanceOf(await user1.getAddress())).to.equal(initialBalance + stakeAmount);

                // Check state reset
                expect(await staking.nftStaked(await user1.getAddress())).to.equal(0);
                expect(await staking.tokenStaked(await user1.getAddress())).to.equal(0);
            });

            it("Should allow unstaking tokens only after lock period with percentage reward", async function () {
                await staking.connect(user1).stake(stakeAmount, 0); // No NFT
                
                // Advance time past lock period
                await time.increase(LOCK_PERIOD + 1);
                
                const initialBalance = await token.balanceOf(await user1.getAddress());
                await staking.connect(user1).unstake();

                // Calculate expected reward: stakeAmount * rewardRate / denominator
                const expectedReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
                const expectedAmount = stakeAmount + expectedReward;
                expect(await token.balanceOf(await user1.getAddress())).to.equal(initialBalance + expectedAmount);
            });

            it("Should apply NFT multiplier for rewards after lock period", async function () {
                await staking.connect(user1).stake(stakeAmount, 1); // Level 1 NFT with 1.5x multiplier
                
                // Advance time past lock period
                await time.increase(LOCK_PERIOD + 1);
                
                const initialBalance = await token.balanceOf(await user1.getAddress());
                await staking.connect(user1).unstake();

                // Calculate expected reward with NFT multiplier
                const baseReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
                const multiplier = 150;
                const expectedReward = (baseReward * BigInt(multiplier)) / BigInt(DENOMINATOR);
                const expectedAmount = stakeAmount + expectedReward;

                expect(await token.balanceOf(await user1.getAddress())).to.equal(initialBalance + expectedAmount);
                
                // Check NFT returned
                expect(await nft.ownerOf(1)).to.equal(await user1.getAddress());
            });

            it("Should handle different NFT levels with different rewards", async function () {
                // User1 stakes with level 1 NFT (1.5x multiplier)
                await staking.connect(user1).stake(stakeAmount, 1);

                // User2 stakes with level 5 NFT (2.5x multiplier)  
                await staking.connect(user2).stake(stakeAmount, 3);

                await time.increase(LOCK_PERIOD + 1);

                const user1InitialBalance = await token.balanceOf(await user1.getAddress());
                const user2InitialBalance = await token.balanceOf(await user2.getAddress());

                await staking.connect(user1).unstake();
                await staking.connect(user2).unstake();

                // Calculate expected rewards
                const baseReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
                const user1ExpectedReward = (baseReward * BigInt(150)) / BigInt(DENOMINATOR);
                const user2ExpectedReward = (baseReward * BigInt(250)) / BigInt(DENOMINATOR);

                expect(await token.balanceOf(await user1.getAddress())).to.equal(
                    user1InitialBalance + stakeAmount + user1ExpectedReward
                );
                expect(await token.balanceOf(await user2.getAddress())).to.equal(
                    user2InitialBalance + stakeAmount + user2ExpectedReward
                );
            });

            it("Should handle zero multiplier NFT correctly", async function () {
                // Set multiplier to 0 for level 1
                await staking.setRewardRateMultiplierByNFT(0, 1);
                await staking.connect(user1).stake(stakeAmount, 1);
                
                await time.increase(LOCK_PERIOD + 1);
                
                const initialBalance = await token.balanceOf(await user1.getAddress());
                await staking.connect(user1).unstake();

                // Should get base reward since multiplier is 0
                const baseReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
                const expectedAmount = stakeAmount + baseReward;
                expect(await token.balanceOf(await user1.getAddress())).to.equal(initialBalance + expectedAmount);
            });

            it("Should handle different stake amounts with percentage rewards", async function () {
                const smallAmount = ethers.parseEther("100");
                const largeAmount = ethers.parseEther("5000");

                // User1 stakes small amount
                await staking.connect(user1).stake(smallAmount, 0);
                // User2 stakes large amount  
                await staking.connect(user2).stake(largeAmount, 0);

                await time.increase(LOCK_PERIOD + 1);

                const user1InitialBalance = await token.balanceOf(await user1.getAddress());
                const user2InitialBalance = await token.balanceOf(await user2.getAddress());

                await staking.connect(user1).unstake();
                await staking.connect(user2).unstake();

                // Calculate expected rewards (10% of staked amount)
                const user1ExpectedReward = (smallAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
                const user2ExpectedReward = (largeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);

                expect(await token.balanceOf(await user1.getAddress())).to.equal(
                    user1InitialBalance + smallAmount + user1ExpectedReward
                );
                expect(await token.balanceOf(await user2.getAddress())).to.equal(
                    user2InitialBalance + largeAmount + user2ExpectedReward
                );

                // Verify larger stake gets larger reward
                expect(user2ExpectedReward).to.be.gt(user1ExpectedReward);
            });
        });

        describe("Failed Unstaking", function () {
            it("Should revert if user is not staking", async function () {
                await expect(
                    staking.connect(user1).unstake()
                ).to.be.revertedWith("user is not staking");
            });
        });
    });

    describe("Reward System Integration", function () {
        const stakeAmount = ethers.parseEther("1000");

        beforeEach(async function () {
            await staking.setNftLimitUsage(3, 1); // For tokenId 1 
            await staking.setNftLimitUsage(3, 2); // For tokenId 2 
            await staking.setNftLimitUsage(3, 3); // For tokenId 3
            
            await staking.setRewardRateMultiplierByNFT(120, 1); // 1.2x
            await staking.setRewardRateMultiplierByNFT(150, 3); // 1.5x
            await staking.setRewardRateMultiplierByNFT(200, 5); // 2x

            // Approve all tokens and NFTs
            await token.connect(user1).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await token.connect(user2).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await token.connect(treasury).approve(await staking.getAddress(), ethers.parseEther("100000"));
            
            await nft.connect(user1).setApprovalForAll(await staking.getAddress(), true);
            await nft.connect(user2).setApprovalForAll(await staking.getAddress(), true);
            await nft.connect(treasury).setApprovalForAll(await staking.getAddress(), true);
        });

        it("Should demonstrate reward difference between tokens-only vs tokens+NFT staking", async function () {
            // User1 stakes tokens only
            await staking.connect(user1).stake(stakeAmount, 0);
            
            // User2 stakes tokens + NFT
            await staking.connect(user2).stake(stakeAmount, 3); // tokenId 3 has level 5 with 2x multiplier
            
            await time.increase(LOCK_PERIOD + 1);
            
            const user1InitialBalance = await token.balanceOf(await user1.getAddress());
            const user2InitialBalance = await token.balanceOf(await user2.getAddress());
            
            await staking.connect(user1).unstake(); // Gets base reward
            await staking.connect(user2).unstake(); // Gets multiplied reward
            
            const user1FinalBalance: bigint = await token.balanceOf(await user1.getAddress());
            const user2FinalBalance: bigint = await token.balanceOf(await user2.getAddress());
            
            const user1Reward: bigint = user1FinalBalance - user1InitialBalance - stakeAmount;
            const user2Reward: bigint = user2FinalBalance - user2InitialBalance - stakeAmount;
            
            // Calculate expected rewards
            const baseReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
            const expectedUser2Reward = (baseReward * BigInt(200)) / BigInt(DENOMINATOR);
            
            // User1 gets base reward (10% of stake)
            expect(user1Reward).to.equal(baseReward);
            
            // User2 gets 2x reward
            expect(user2Reward).to.equal(expectedUser2Reward);
            
            // User2 should get more reward than User1
            expect(user2Reward).to.be.gt(user1Reward);
        });

        it("Should handle multiple users with different NFT levels simultaneously", async function () {
            // Multiple users stake with different NFT levels
            await staking.connect(user1).stake(stakeAmount, 1); // tokenId 1 has level 1: 1.2x
            await staking.connect(user2).stake(stakeAmount, 3); // tokenId 3 has level 5: 2x
            
            expect(await staking.totalUsers()).to.equal(2);
            expect(await staking.totalStakedNFT()).to.equal(2);
            expect(await staking.totalStakedToken()).to.equal(stakeAmount * BigInt(2));
            
            await time.increase(LOCK_PERIOD + 1);
            
            const user1InitialBalance = await token.balanceOf(await user1.getAddress());
            const user2InitialBalance = await token.balanceOf(await user2.getAddress());
            
            await staking.connect(user1).unstake();
            await staking.connect(user2).unstake();
            
            // Check final state
            expect(await staking.totalUsers()).to.equal(0);
            expect(await staking.totalStakedNFT()).to.equal(0);
            expect(await staking.totalStakedToken()).to.equal(0);
            
            // Calculate expected rewards
            const baseReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
            const user1Reward = (baseReward * BigInt(120)) / BigInt(DENOMINATOR);
            const user2Reward = (baseReward * BigInt(200)) / BigInt(DENOMINATOR);
            
            expect(await token.balanceOf(await user1.getAddress())).to.equal(
                user1InitialBalance + stakeAmount + user1Reward
            );
            expect(await token.balanceOf(await user2.getAddress())).to.equal(
                user2InitialBalance + stakeAmount + user2Reward
            );
        });

        it("Should scale rewards proportionally with different stake amounts", async function () {
            const smallStake = ethers.parseEther("500");
            const largeStake = ethers.parseEther("2000");
            
            // Both users stake with different NFT levels and amounts
            await staking.connect(user1).stake(smallStake, 1); // Level 1 NFT (tokenId 1)
            await staking.connect(user2).stake(largeStake, 3); // Level 5 NFT (tokenId 3)
            
            await time.increase(LOCK_PERIOD + 1);
            
            const user1InitialBalance = await token.balanceOf(await user1.getAddress());
            const user2InitialBalance = await token.balanceOf(await user2.getAddress());
            
            await staking.connect(user1).unstake();
            await staking.connect(user2).unstake();
            
            // Calculate expected rewards
            const user1BaseReward = (smallStake * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
            const user1FinalReward = (user1BaseReward * BigInt(120)) / BigInt(DENOMINATOR); // 1.2x multiplier
            
            const user2BaseReward = (largeStake * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
            const user2FinalReward = (user2BaseReward * BigInt(200)) / BigInt(DENOMINATOR); // 2x multiplier for level 5
            
            expect(await token.balanceOf(await user1.getAddress())).to.equal(
                user1InitialBalance + smallStake + user1FinalReward
            );
            expect(await token.balanceOf(await user2.getAddress())).to.equal(
                user2InitialBalance + largeStake + user2FinalReward
            );
            
            // Larger stake should get larger absolute reward
            expect(user2FinalReward).to.be.gt(user1FinalReward);
        });
    });

    describe("Edge Cases and Security", function () {
        const stakeAmount = ethers.parseEther("1000");

        beforeEach(async function () {
            await staking.setNftLimitUsage(5, 1);
            await token.connect(user1).approve(await staking.getAddress(), ethers.parseEther("10000"));
            await nft.connect(user1).approve(await staking.getAddress(), 1);
            await token.connect(treasury).approve(await staking.getAddress(), ethers.parseEther("100000"));
            await nft.connect(treasury).setApprovalForAll(await staking.getAddress(), true);
        });

        it("Should handle exact minimum stake amount", async function () {
            await expect(staking.connect(user1).stake(MIN_STAKE_AMOUNT, 1)).to.not.be.reverted;
            expect(await staking.tokenStaked(await user1.getAddress())).to.equal(MIN_STAKE_AMOUNT);
        });

        it("Should handle zero amount with proper validation", async function () {
            await expect(staking.connect(user1).stake(0, 1)).to.be.revertedWith("Amount invalid");
        });

        it("Should handle very small stake amounts", async function () {
            const verySmallAmount = MIN_STAKE_AMOUNT; // Exactly minimum
            await staking.connect(user1).stake(verySmallAmount, 0);
            
            await time.increase(LOCK_PERIOD + 1);
            
            const initialBalance = await token.balanceOf(await user1.getAddress());
            await staking.connect(user1).unstake();
            
            // Even small amounts should get proportional rewards
            const expectedReward = (verySmallAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
            expect(await token.balanceOf(await user1.getAddress())).to.equal(
                initialBalance + verySmallAmount + expectedReward
            );
        });

        it("Should handle time-based edge cases correctly", async function () {
            await staking.connect(user1).stake(stakeAmount, 1);
            
            // Unstake exactly at lock period end
            await time.increaseTo((await staking.stakedAt(await user1.getAddress())) + BigInt(LOCK_PERIOD));
            
            const initialBalance = await token.balanceOf(await user1.getAddress());
            await staking.connect(user1).unstake();
            
            // Should get reward since we're at exactly lock period end
            const expectedReward = (stakeAmount * BigInt(REWARD_RATE)) / BigInt(DENOMINATOR);
            expect(await token.balanceOf(await user1.getAddress())).to.equal(
                initialBalance + stakeAmount + expectedReward
            );
        });

        it("Should handle different reward rates correctly", async function () {
            // Change reward rate to 5%
            await staking.setRewardRate(5);
            
            await staking.connect(user1).stake(stakeAmount, 0);
            await time.increase(LOCK_PERIOD + 1);
            
            const initialBalance = await token.balanceOf(await user1.getAddress());
            await staking.connect(user1).unstake();
            
            // Should get 5% reward
            const expectedReward = (stakeAmount * BigInt(5)) / BigInt(DENOMINATOR);
            expect(await token.balanceOf(await user1.getAddress())).to.equal(
                initialBalance + stakeAmount + expectedReward
            );
        });
    });
}); 
import { expect } from "chai";
import { ethers } from "hardhat";

describe("NFT", function () {
    let nft: any;
    let owner: any;
    let minter: any;
    let user1: any;
    let user2: any;

    const NFT_NAME = "BNW NFT";
    const NFT_SYMBOL = "BNW";
    const MAX_LEVEL = 4;
    const BASE_URI = "https://gray-intermediate-canid-418.mypinata.cloud/ipfs/";

    beforeEach(async () => {
        [owner, minter, user1, user2] = await ethers.getSigners();

        // Deploy NFT contract
        const NFTFactory = await ethers.getContractFactory("NFT");
        nft = await NFTFactory.deploy(
            NFT_NAME,
            NFT_SYMBOL,
            MAX_LEVEL,
            BASE_URI
        );
        await nft.waitForDeployment();
    });

    describe("Deployment", function () {
        it("should set the correct name and symbol", async function () {
            expect(await nft.name()).to.equal(NFT_NAME);
            expect(await nft.symbol()).to.equal(NFT_SYMBOL);
        });

        it("should set the correct max level", async function () {
            expect(await nft.maxLevel()).to.equal(MAX_LEVEL);
        });

        it("should set the correct base URI", async function () {
            expect(await nft.baseURI()).to.equal(BASE_URI);
        });

        it("should set owner correctly", async function () {
            expect(await nft.owner()).to.equal(owner.address);
        });

        it("should initialize currentIndex to 1", async function () {
            expect(await nft.currentIndex()).to.equal(1);
        });

        it("should not have any minters initially", async function () {
            expect(await nft.minter(minter.address)).to.equal(false);
            expect(await nft.minter(user1.address)).to.equal(false);
        });
    });

    describe("Minter Management", function () {
        it("should allow owner to set minter", async function () {
            const tx = await nft.setMinter(minter.address, true);
            const receipt = await tx.wait();
            const block = await ethers.provider.getBlock(receipt!.blockNumber);

            await expect(tx)
                .to.emit(nft, "SetMinter")
                .withArgs(minter.address, true, block!.timestamp);

            expect(await nft.minter(minter.address)).to.equal(true);
        });

        it("should allow owner to remove minter", async function () {
            // First set as minter
            await nft.setMinter(minter.address, true);
            expect(await nft.minter(minter.address)).to.equal(true);

            // Then remove minter status
            const tx = await nft.setMinter(minter.address, false);
            const receipt = await tx.wait();
            const block = await ethers.provider.getBlock(receipt!.blockNumber);

            await expect(tx)
                .to.emit(nft, "SetMinter")
                .withArgs(minter.address, false, block!.timestamp);

            expect(await nft.minter(minter.address)).to.equal(false);
        });

        it("should revert if non-owner tries to set minter", async function () {
            await expect(
                nft.connect(user1).setMinter(minter.address, true)
            ).to.be.reverted;
        });

        it("should allow setting multiple minters", async function () {
            await nft.setMinter(minter.address, true);
            await nft.setMinter(user1.address, true);

            expect(await nft.minter(minter.address)).to.equal(true);
            expect(await nft.minter(user1.address)).to.equal(true);
        });
    });

    describe("Max Level Management", function () {
        it("should allow owner to set max level", async function () {
            const newMaxLevel = 10;

            await expect(nft.setMaxLevel(newMaxLevel))
                .to.emit(nft, "SetMaxLevel")
                .withArgs(newMaxLevel);

            expect(await nft.maxLevel()).to.equal(newMaxLevel);
        });

        it("should revert if non-owner tries to set max level", async function () {
            await expect(
                nft.connect(user1).setMaxLevel(10)
            ).to.be.reverted;
        });

        it("should allow setting max level to zero", async function () {
            await nft.setMaxLevel(0);
            expect(await nft.maxLevel()).to.equal(0);
        });

        it("should allow setting max level to very large number", async function () {
            const largeLevel = 1000000;
            await nft.setMaxLevel(largeLevel);
            expect(await nft.maxLevel()).to.equal(largeLevel);
        });
    });

    describe("Base URI Management", function () {
        it("should allow owner to set base URI", async function () {
            const newBaseURI = "https://new-base-uri.com/";

            await expect(nft.setBaseURI(newBaseURI))
                .to.emit(nft, "SetBaseURI")
                .withArgs(newBaseURI);

            // Check both the public variable and the internal function
            expect(await nft.baseURI()).to.equal(newBaseURI);
        });

        it("should revert if non-owner tries to set base URI", async function () {
            await expect(
                nft.connect(user1).setBaseURI("https://malicious-uri.com/")
            ).to.be.reverted;
        });

        it("should allow setting empty base URI", async function () {
            await nft.setBaseURI("");
            expect(await nft.baseURI()).to.equal("");
        });

        it("should update baseURI public variable when setBaseURI is called", async function () {
            const newBaseURI = "https://updated-uri.com/";

            // Initial baseURI
            expect(await nft.baseURI()).to.equal(BASE_URI);

            // Update baseURI
            await nft.setBaseURI(newBaseURI);

            // Check updated value
            expect(await nft.baseURI()).to.equal(newBaseURI);
        });

        it("should handle multiple baseURI updates", async function () {
            const firstURI = "https://first-uri.com/";
            const secondURI = "https://second-uri.com/";
            const thirdURI = "https://third-uri.com/";

            await nft.setBaseURI(firstURI);
            expect(await nft.baseURI()).to.equal(firstURI);

            await nft.setBaseURI(secondURI);
            expect(await nft.baseURI()).to.equal(secondURI);

            await nft.setBaseURI(thirdURI);
            expect(await nft.baseURI()).to.equal(thirdURI);
        });

        it("should handle special characters in base URI", async function () {
            const specialURI = "https://test-uri_with@special#chars.com/path/";

            await nft.setBaseURI(specialURI);
            expect(await nft.baseURI()).to.equal(specialURI);
        });

        it("should handle very long base URI", async function () {
            const longURI = "https://" + "a".repeat(500) + ".com/";

            await nft.setBaseURI(longURI);
            expect(await nft.baseURI()).to.equal(longURI);
        });
    });

    describe("Token URI Management", function () {
        beforeEach(async function () {
            await nft.setMinter(minter.address, true);
        });

        it("should allow owner to set token URI for specific level", async function () {
            const level = 1;
            const tokenURI = "level1.json";

            await expect(nft.setTokenURI(level, tokenURI))
                .to.not.be.reverted;
        });

        it("should revert if non-owner tries to set token URI", async function () {
            await expect(
                nft.connect(user1).setTokenURI(1, "level1.json")
            ).to.be.reverted;
        });

        it("should allow setting token URI for different levels", async function () {
            await nft.setTokenURI(1, "level1.json");
            await nft.setTokenURI(2, "level2.json");
            await nft.setTokenURI(3, "level3.json");

            // No direct way to verify _tokenURIs mapping, but we can test through tokenURI function
        });

        it("should allow updating existing token URI", async function () {
            const level = 1;

            // Set initial URI
            await nft.setTokenURI(level, "initial.json");

            // Update URI
            await nft.setTokenURI(level, "updated.json");

            // Verify through tokenURI function
            await nft.connect(minter).mint(user1.address, level);
            const tokenURI = await nft.tokenURI(1);
            expect(tokenURI).to.equal(BASE_URI + "updated.json");
        });

        it("should allow setting empty token URI", async function () {
            await nft.setTokenURI(1, "");

            // Test through tokenURI function
            await nft.connect(minter).mint(user1.address, 1);
            const tokenURI = await nft.tokenURI(1);
            expect(tokenURI).to.equal(""); // Should be empty since _tokenURIs[1] is empty
        });

        it("should allow setting token URI for level 0", async function () {
            // Even though level 0 can't be minted, we should be able to set its URI
            await expect(nft.setTokenURI(0, "level0.json"))
                .to.not.be.reverted;
        });

        it("should allow setting token URI for levels beyond maxLevel", async function () {
            const beyondMaxLevel = MAX_LEVEL + 5;
            await expect(nft.setTokenURI(beyondMaxLevel, "beyond.json"))
                .to.not.be.reverted;
        });

        it("should handle very long token URI strings", async function () {
            const longURI = "a".repeat(1000) + ".json";
            await expect(nft.setTokenURI(1, longURI))
                .to.not.be.reverted;
        });

        it("should handle special characters in token URI", async function () {
            const specialURI = "level-1_special@#$%^&*().json";
            await expect(nft.setTokenURI(1, specialURI))
                .to.not.be.reverted;
        });
    });

    describe("Minting", function () {
        beforeEach(async function () {
            // Set minter for testing
            await nft.setMinter(minter.address, true);
        });

        it("should allow minter to mint NFT with valid level", async function () {
            const level = 2;
            const tokenId = 1;

            await expect(nft.connect(minter).mint(user1.address, level))
                .to.emit(nft, "Transfer")
                .withArgs(ethers.ZeroAddress, user1.address, tokenId);

            expect(await nft.ownerOf(tokenId)).to.equal(user1.address);
            expect(await nft.level(tokenId)).to.equal(level);
            expect(await nft.currentIndex()).to.equal(2);
        });

        it("should increment currentIndex after each mint", async function () {
            await nft.connect(minter).mint(user1.address, 1);
            expect(await nft.currentIndex()).to.equal(2);

            await nft.connect(minter).mint(user1.address, 2);
            expect(await nft.currentIndex()).to.equal(3);

            await nft.connect(minter).mint(user2.address, 3);
            expect(await nft.currentIndex()).to.equal(4);
        });

        it("should revert if non-minter tries to mint", async function () {
            await expect(
                nft.connect(user1).mint(user1.address, 1)
            ).to.be.revertedWith("Only Minter");
        });

        it("should revert if level is 0", async function () {
            await expect(
                nft.connect(minter).mint(user1.address, 0)
            ).to.be.revertedWith("level wrong");
        });

        it("should revert if level exceeds maxLevel", async function () {
            await expect(
                nft.connect(minter).mint(user1.address, MAX_LEVEL + 1)
            ).to.be.revertedWith("level wrong");
        });

        it("should allow minting at maxLevel", async function () {
            await expect(nft.connect(minter).mint(user1.address, MAX_LEVEL))
                .to.not.be.reverted;

            expect(await nft.level(1)).to.equal(MAX_LEVEL);
        });

        it("should allow minting multiple NFTs to same address", async function () {
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user1.address, 2);

            expect(await nft.balanceOf(user1.address)).to.equal(2);
            expect(await nft.ownerOf(1)).to.equal(user1.address);
            expect(await nft.ownerOf(2)).to.equal(user1.address);
        });

        it("should allow minting to different addresses", async function () {
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user2.address, 2);

            expect(await nft.ownerOf(1)).to.equal(user1.address);
            expect(await nft.ownerOf(2)).to.equal(user2.address);
        });

        it("should store correct level for each token", async function () {
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user1.address, 3);
            await nft.connect(minter).mint(user2.address, 4);

            expect(await nft.level(1)).to.equal(1);
            expect(await nft.level(2)).to.equal(3);
            expect(await nft.level(3)).to.equal(4);
        });

        it("should revert if trying to mint to zero address", async function () {
            await expect(
                nft.connect(minter).mint(ethers.ZeroAddress, 1)
            ).to.be.reverted;
        });
    });

    describe("Burning", function () {
        beforeEach(async function () {
            await nft.setMinter(minter.address, true);
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user2.address, 2);
        });

        it("should allow owner to burn their NFT", async function () {
            const tokenId = 1;

            await expect(nft.connect(user1).burn(tokenId))
                .to.emit(nft, "Transfer")
                .withArgs(user1.address, ethers.ZeroAddress, tokenId);

            await expect(nft.ownerOf(tokenId)).to.be.reverted;
        });

        it("should allow approved address to burn NFT", async function () {
            const tokenId = 1;

            // Approve user2 to manage tokenId
            await nft.connect(user1).approve(user2.address, tokenId);

            await expect(nft.connect(user2).burn(tokenId))
                .to.emit(nft, "Transfer")
                .withArgs(user1.address, ethers.ZeroAddress, tokenId);

            await expect(nft.ownerOf(tokenId)).to.be.reverted;
        });

        it("should allow operator to burn NFT", async function () {
            const tokenId = 1;

            // Set user2 as operator for all user1's tokens
            await nft.connect(user1).setApprovalForAll(user2.address, true);

            await expect(nft.connect(user2).burn(tokenId))
                .to.emit(nft, "Transfer")
                .withArgs(user1.address, ethers.ZeroAddress, tokenId);

            await expect(nft.ownerOf(tokenId)).to.be.reverted;
        });

        it("should revert if unauthorized user tries to burn", async function () {
            const tokenId = 1;

            await expect(
                nft.connect(user2).burn(tokenId)
            ).to.be.revertedWith("Not owner nor approved");
        });

        it("should revert if trying to burn non-existent token", async function () {
            const nonExistentTokenId = 999;

            await expect(
                nft.connect(user1).burn(nonExistentTokenId)
            ).to.be.reverted;
        });

        it("should update balance after burning", async function () {
            const initialBalance = await nft.balanceOf(user1.address);

            await nft.connect(user1).burn(1);

            expect(await nft.balanceOf(user1.address)).to.equal(initialBalance - BigInt(1));
        });
    });

    describe("Token URI", function () {
        beforeEach(async function () {
            await nft.setMinter(minter.address, true);
        });

        it("should return empty string when _tokenURIs for level is not set", async function () {
            const level = 2;
            await nft.connect(minter).mint(user1.address, level);

            // Since _tokenURIs[level] is empty, should return empty string
            const tokenURI = await nft.tokenURI(1);
            expect(tokenURI).to.equal("");
        });

        it("should return correct token URI when both base URI and level URI are set", async function () {
            const level = 2;
            const levelURI = "level2.json";

            // Set token URI for level
            await nft.setTokenURI(level, levelURI);

            // Mint NFT with that level
            await nft.connect(minter).mint(user1.address, level);

            // Should return concatenated URI
            const tokenURI = await nft.tokenURI(1);
            expect(tokenURI).to.equal(BASE_URI + levelURI);
        });

        it("should return empty string when base URI is empty even if level URI is set", async function () {
            const level = 1;
            const levelURI = "level1.json";

            // Set empty base URI
            await nft.setBaseURI("");

            // Set token URI for level
            await nft.setTokenURI(level, levelURI);

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            const tokenURI = await nft.tokenURI(1);
            expect(tokenURI).to.equal("");
        });

        it("should return empty string when level URI is empty even if base URI is set", async function () {
            const level = 1;

            // Base URI is already set in beforeEach
            // Don't set token URI for level (so it remains empty)

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            const tokenURI = await nft.tokenURI(1);
            expect(tokenURI).to.equal("");
        });

        it("should handle different levels with different URIs", async function () {
            // Set different URIs for different levels
            await nft.setTokenURI(1, "level1.json");
            await nft.setTokenURI(2, "level2.json");
            await nft.setTokenURI(3, "level3.json");

            // Mint NFTs with different levels
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user1.address, 2);
            await nft.connect(minter).mint(user1.address, 3);

            // Check each token URI
            expect(await nft.tokenURI(1)).to.equal(BASE_URI + "level1.json");
            expect(await nft.tokenURI(2)).to.equal(BASE_URI + "level2.json");
            expect(await nft.tokenURI(3)).to.equal(BASE_URI + "level3.json");
        });

        it("should update token URI when base URI changes", async function () {
            const level = 1;
            const levelURI = "level1.json";

            // Set token URI for level
            await nft.setTokenURI(level, levelURI);

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            // Check initial URI
            expect(await nft.tokenURI(1)).to.equal(BASE_URI + levelURI);

            // Change base URI
            const newBaseURI = "https://new-uri.com/";
            await nft.setBaseURI(newBaseURI);

            // Check updated URI
            expect(await nft.tokenURI(1)).to.equal(newBaseURI + levelURI);

            // Also verify the baseURI public variable is updated
            expect(await nft.baseURI()).to.equal(newBaseURI);
        });

        it("should update token URI when level URI changes", async function () {
            const level = 1;
            const initialLevelURI = "initial.json";
            const updatedLevelURI = "updated.json";

            // Set initial token URI
            await nft.setTokenURI(level, initialLevelURI);

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            // Check initial URI
            expect(await nft.tokenURI(1)).to.equal(BASE_URI + initialLevelURI);

            // Update token URI for level
            await nft.setTokenURI(level, updatedLevelURI);

            // Check updated URI
            expect(await nft.tokenURI(1)).to.equal(BASE_URI + updatedLevelURI);
        });

        it("should revert for non-existent token", async function () {
            await expect(nft.tokenURI(999)).to.be.reverted;
        });

        it("should handle multiple tokens with same level", async function () {
            const level = 2;
            const levelURI = "level2.json";

            // Set token URI for level
            await nft.setTokenURI(level, levelURI);

            // Mint multiple NFTs with same level
            await nft.connect(minter).mint(user1.address, level);
            await nft.connect(minter).mint(user2.address, level);

            // Both should have same URI
            expect(await nft.tokenURI(1)).to.equal(BASE_URI + levelURI);
            expect(await nft.tokenURI(2)).to.equal(BASE_URI + levelURI);
        });

        it("should handle edge case with very long URIs", async function () {
            const level = 1;
            const longBaseURI = "https://" + "a".repeat(100) + ".com/";
            const longLevelURI = "b".repeat(100) + ".json";

            // Set long URIs
            await nft.setBaseURI(longBaseURI);
            await nft.setTokenURI(level, longLevelURI);

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            // Should concatenate correctly
            const expectedURI = longBaseURI + longLevelURI;
            expect(await nft.tokenURI(1)).to.equal(expectedURI);

            // Verify baseURI public variable
            expect(await nft.baseURI()).to.equal(longBaseURI);
        });

        it("should return empty string when level URI is set to empty string", async function () {
            const level = 1;

            // Set token URI to empty string
            await nft.setTokenURI(level, "");

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            // Should return empty string
            expect(await nft.tokenURI(1)).to.equal("");
        });

        it("should use _baseURI() internal function correctly", async function () {
            const level = 1;
            const levelURI = "level1.json";

            // Set token URI for level
            await nft.setTokenURI(level, levelURI);

            // Mint NFT
            await nft.connect(minter).mint(user1.address, level);

            // The tokenURI should use the _baseURI() function internally
            const tokenURI = await nft.tokenURI(1);
            const expectedURI = await nft.baseURI() + levelURI;
            expect(tokenURI).to.equal(expectedURI);
        });
    });

    describe("Level Updates After Max Level Change", function () {
        beforeEach(async function () {
            await nft.setMinter(minter.address, true);
        });

        it("should allow minting with new max level after increase", async function () {
            // Mint at current max level
            await nft.connect(minter).mint(user1.address, MAX_LEVEL);

            // Increase max level
            const newMaxLevel = 10;
            await nft.setMaxLevel(newMaxLevel);

            // Should now allow minting at higher level
            await expect(nft.connect(minter).mint(user1.address, newMaxLevel))
                .to.not.be.reverted;
        });

        it("should prevent minting above new max level after decrease", async function () {
            // Increase max level first
            await nft.setMaxLevel(10);

            // Mint at high level
            await nft.connect(minter).mint(user1.address, 8);

            // Decrease max level
            await nft.setMaxLevel(5);

            // Should not allow minting above new max level
            await expect(
                nft.connect(minter).mint(user1.address, 6)
            ).to.be.revertedWith("level wrong");
        });

        it("existing tokens should keep their level after max level change", async function () {
            // Mint at max level
            await nft.connect(minter).mint(user1.address, MAX_LEVEL);
            expect(await nft.level(1)).to.equal(MAX_LEVEL);

            // Change max level
            await nft.setMaxLevel(10);

            // Existing token should keep its level
            expect(await nft.level(1)).to.equal(MAX_LEVEL);
        });
    });

    describe("Edge Cases", function () {
        beforeEach(async function () {
            await nft.setMinter(minter.address, true);
        });

        it("should handle very large token IDs", async function () {
            // Mint many tokens to test large token IDs
            for (let i = 0; i < 10; i++) {
                await nft.connect(minter).mint(user1.address, 1);
            }

            expect(await nft.currentIndex()).to.equal(11);
            expect(await nft.ownerOf(10)).to.equal(user1.address);
        });

        it("should handle minter removal during operation", async function () {
            // Mint one token
            await nft.connect(minter).mint(user1.address, 1);

            // Remove minter status
            await nft.setMinter(minter.address, false);

            // Should not be able to mint anymore
            await expect(
                nft.connect(minter).mint(user1.address, 1)
            ).to.be.revertedWith("Only Minter");
        });

        it("should handle multiple minters", async function () {
            await nft.setMinter(user1.address, true);

            // Both minters should be able to mint
            await nft.connect(minter).mint(user2.address, 1);
            await nft.connect(user1).mint(user2.address, 2);

            expect(await nft.balanceOf(user2.address)).to.equal(2);
        });

        it("should handle max level set to 0", async function () {
            await nft.setMaxLevel(0);

            // Should not be able to mint any level
            await expect(
                nft.connect(minter).mint(user1.address, 1)
            ).to.be.revertedWith("level wrong");
        });

        it("should maintain baseURI consistency across operations", async function () {
            const newBaseURI = "https://consistent-uri.com/";

            // Set new base URI
            await nft.setBaseURI(newBaseURI);
            expect(await nft.baseURI()).to.equal(newBaseURI);

            // Perform various operations
            await nft.setMinter(user1.address, true);
            await nft.setMaxLevel(10);
            await nft.setTokenURI(1, "test.json");

            // baseURI should remain unchanged
            expect(await nft.baseURI()).to.equal(newBaseURI);
        });
    });

    describe("Integration Tests", function () {
        it("should handle complete NFT lifecycle", async function () {
            // Setup minter
            await nft.setMinter(minter.address, true);

            // Set token URI
            await nft.setTokenURI(2, "level2.json");

            // Mint NFT
            await nft.connect(minter).mint(user1.address, 2);
            const tokenId = 1;

            // Verify ownership and level
            expect(await nft.ownerOf(tokenId)).to.equal(user1.address);
            expect(await nft.level(tokenId)).to.equal(2);
            expect(await nft.tokenURI(tokenId)).to.equal(BASE_URI + "level2.json");

            // Transfer NFT
            await nft.connect(user1).transferFrom(user1.address, user2.address, tokenId);
            expect(await nft.ownerOf(tokenId)).to.equal(user2.address);

            // Burn NFT
            await nft.connect(user2).burn(tokenId);
            await expect(nft.ownerOf(tokenId)).to.be.reverted;
        });

        it("should handle admin operations during active usage", async function () {
            await nft.setMinter(minter.address, true);

            // Set initial token URIs
            await nft.setTokenURI(1, "level1.json");
            await nft.setTokenURI(2, "level2.json");

            // Mint some NFTs
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user2.address, 2);

            // Change base URI
            const newBaseURI = "https://updated-uri.com/";
            await nft.setBaseURI(newBaseURI);

            // Verify baseURI public variable is updated
            expect(await nft.baseURI()).to.equal(newBaseURI);

            // Change max level
            await nft.setMaxLevel(8);

            // Set new token URI and mint with new max level
            await nft.setTokenURI(6, "level6.json");
            await nft.connect(minter).mint(user1.address, 6);

            // Verify all operations worked
            expect(await nft.level(3)).to.equal(6);
            expect(await nft.maxLevel()).to.equal(8);
            expect(await nft.baseURI()).to.equal(newBaseURI);
            expect(await nft.tokenURI(1)).to.equal(newBaseURI + "level1.json");
            expect(await nft.tokenURI(2)).to.equal(newBaseURI + "level2.json");
            expect(await nft.tokenURI(3)).to.equal(newBaseURI + "level6.json");
        });

        it("should handle complex minter management scenario", async function () {
            // Set multiple minters
            await nft.setMinter(minter.address, true);
            await nft.setMinter(user1.address, true);

            // Both mint tokens
            await nft.connect(minter).mint(user2.address, 1);
            await nft.connect(user1).mint(user2.address, 2);

            // Remove one minter
            await nft.setMinter(minter.address, false);

            // Only user1 should be able to mint now
            await expect(
                nft.connect(minter).mint(user2.address, 3)
            ).to.be.revertedWith("Only Minter");

            await nft.connect(user1).mint(user2.address, 3);

            expect(await nft.balanceOf(user2.address)).to.equal(3);
        });

        it("should handle baseURI changes affecting existing and new tokens", async function () {
            await nft.setMinter(minter.address, true);

            // Set token URIs for different levels
            await nft.setTokenURI(1, "level1.json");
            await nft.setTokenURI(2, "level2.json");

            // Mint tokens with initial base URI
            await nft.connect(minter).mint(user1.address, 1);
            await nft.connect(minter).mint(user1.address, 2);

            // Verify initial URIs
            expect(await nft.tokenURI(1)).to.equal(BASE_URI + "level1.json");
            expect(await nft.tokenURI(2)).to.equal(BASE_URI + "level2.json");

            // Change base URI
            const newBaseURI = "https://new-domain.com/";
            await nft.setBaseURI(newBaseURI);

            // Verify baseURI public variable
            expect(await nft.baseURI()).to.equal(newBaseURI);

            // Existing tokens should use new base URI
            expect(await nft.tokenURI(1)).to.equal(newBaseURI + "level1.json");
            expect(await nft.tokenURI(2)).to.equal(newBaseURI + "level2.json");

            // Mint new token
            await nft.setTokenURI(3, "level3.json");
            await nft.connect(minter).mint(user1.address, 3);

            // New token should also use new base URI
            expect(await nft.tokenURI(3)).to.equal(newBaseURI + "level3.json");
        });
    });
});
import { expect } from "chai";
import { ethers } from "hardhat";

describe("Token", function () {
    let token: any;
    let owner: any;
    let addr1: any;
    let addr2: any;

    const buyFee = 5;
    const sellFee = 5;
    const maxSupply = ethers.parseEther("1000000000");
    const initialSupply = ethers.parseEther("100000000");
    const feeEndTime = Math.floor(Date.now() / 1000) + 3600;

    beforeEach(async () => {
        [owner, addr1, addr2] = await ethers.getSigners();

        // Deploy Token
        const Token = await ethers.getContractFactory("Token");
        token = await Token.deploy(
            "BNW Token",
            "BNW",
            buyFee,
            sellFee,
            feeEndTime,
            maxSupply,
            initialSupply
        );
        await token.waitForDeployment();
    });

    describe("Deployment", function () {
        it("should set the right name and symbol", async function () {
            expect(await token.name()).to.equal("BNW Token");
            expect(await token.symbol()).to.equal("BNW");
            expect(await token.buyFee()).to.equal(buyFee);
            expect(await token.sellFee()).to.equal(sellFee);
            expect(await token.feeEndTime()).to.equal(feeEndTime);
            expect(await token.maxSupply()).to.equal(maxSupply);
        });

        it("should mark owner as excluded from fees", async function () {
            expect(await token.isExcludedFromFees(owner.address)).to.equal(true);
        });

        it("should assign the initial supply to the owner", async function () {
            expect(await token.balanceOf(owner.address)).to.equal(initialSupply);
        });

        it("should set owner as minter", async function () {
            expect(await token.minters(owner.address)).to.equal(true);
        });
    });

    describe("Pair Management", function () {
        it("should allow owner to add new pairs", async function () {
            const newPairAddress = addr1.address; // Using addr1 as mock pair

            await expect(token.setPair(newPairAddress, true))
                .to.emit(token, "SetPair")
                .withArgs(newPairAddress, true);

            expect(await token.pairs(newPairAddress)).to.equal(true);
        });

        it("should allow owner to remove pairs", async function () {
            await token.setPair(addr1.address, false);
            expect(await token.pairs(addr1.address)).to.equal(false);
        });

        it("should revert if non-owner tries to manage pairs", async function () {
            await expect(
                token.connect(addr1).setPair(addr1.address, true)
            ).to.be.reverted;
        });
    });

    describe("setBuyFee", function () {
        it("should allow owner to set buy fee", async function () {
            await token.setBuyFee(7);
            expect(await token.buyFee()).to.equal(7);
        });

        it("should emit SetBuyFee event", async function () {
            await expect(token.setBuyFee(10))
                .to.emit(token, "SetBuyFee")
                .withArgs(10);
        });

        it("should revert if fee > 20%", async function () {
            await expect(token.setBuyFee(21)).to.be.revertedWith("Buy fee must be less than or equal to 20%");
        });

        it("should revert if non-owner tries", async function () {
            await expect(token.connect(addr1).setBuyFee(5)).to.be.reverted;
        });
    });

    describe("Minter Management", function () {
        it("should allow owner to set minter", async function () {
            await expect(token.setMinter(addr1.address, true))
                .to.emit(token, "SetMinter")
                .withArgs(addr1.address, true);

            expect(await token.minters(addr1.address)).to.equal(true);
        });

        it("should allow owner to remove minter", async function () {
            // First set addr1 as minter
            await token.setMinter(addr1.address, true);
            expect(await token.minters(addr1.address)).to.equal(true);

            // Then remove minter status
            await expect(token.setMinter(addr1.address, false))
                .to.emit(token, "SetMinter")
                .withArgs(addr1.address, false);

            expect(await token.minters(addr1.address)).to.equal(false);
        });

        it("should revert if non-owner tries to set minter", async function () {
            await expect(
                token.connect(addr1).setMinter(addr1.address, true)
            ).to.be.reverted;
        });

        it("should have owner as default minter", async function () {
            expect(await token.minters(owner.address)).to.equal(true);
        });
    });

    describe("Minting", function () {
        it("should allow minter to mint tokens", async function () {
            const mintAmount = ethers.parseEther("1000");
            const initialBalance = await token.balanceOf(addr1.address);
            const initialTotalSupply = await token.totalSupply();

            await token.mint(addr1.address, mintAmount);

            expect(await token.balanceOf(addr1.address)).to.equal(initialBalance + mintAmount);
            expect(await token.totalSupply()).to.equal(initialTotalSupply + mintAmount);
        });

        it("should allow multiple minters to mint", async function () {
            // Set addr1 as minter
            await token.setMinter(addr1.address, true);

            const mintAmount = ethers.parseEther("500");

            // Owner mints
            await token.mint(addr1.address, mintAmount);
            const balanceAfterOwnerMint = await token.balanceOf(addr1.address);

            // addr1 mints
            await token.connect(addr1).mint(addr1.address, mintAmount);
            const balanceAfterAddr1Mint = await token.balanceOf(addr1.address);

            expect(balanceAfterAddr1Mint).to.equal(balanceAfterOwnerMint + mintAmount);
        });

        it("should revert if non-minter tries to mint", async function () {
            const mintAmount = ethers.parseEther("1000");

            await expect(
                token.connect(addr1).mint(addr1.address, mintAmount)
            ).to.be.revertedWith("Not a minter");
        });

        it("should revert if minting exceeds max supply", async function () {
            const maxSupply = await token.maxSupply();
            const excessAmount = maxSupply + BigInt(1);

            await expect(
                token.mint(addr1.address, excessAmount)
            ).to.be.revertedWith("Exceeds max supply");
        });

        it("should allow minting up to max supply", async function () {
            const currentSupply = await token.totalSupply();
            const maxSupply = await token.maxSupply();
            const remainingSupply = maxSupply - currentSupply;

            // Should succeed
            await token.mint(addr1.address, remainingSupply);
            expect(await token.totalSupply()).to.equal(maxSupply);

            // Next mint should fail
            await expect(
                token.mint(addr1.address, 1)
            ).to.be.revertedWith("Exceeds max supply");
        });

        it("should revert if removed minter tries to mint", async function () {
            // Set addr1 as minter
            await token.setMinter(addr1.address, true);

            // Verify addr1 can mint
            await token.connect(addr1).mint(addr1.address, ethers.parseEther("100"));

            // Remove minter status
            await token.setMinter(addr1.address, false);

            // Should now fail
            await expect(
                token.connect(addr1).mint(addr1.address, ethers.parseEther("100"))
            ).to.be.revertedWith("Not a minter");
        });

        it("should mint to different addresses", async function () {
            const [, , addr2, addr3] = await ethers.getSigners();
            const mintAmount = ethers.parseEther("1000");

            await token.mint(addr2.address, mintAmount);
            await token.mint(addr3.address, mintAmount);

            expect(await token.balanceOf(addr2.address)).to.equal(mintAmount);
            expect(await token.balanceOf(addr3.address)).to.equal(mintAmount);
        });
    });

    describe("setFeeEndTime", function () {
        it("should allow owner to set fee end time", async function () {
            const newFeeEndTime = Math.floor(Date.now() / 1000) + 7200; // 2 hours from now

            await token.setFeeEndTime(newFeeEndTime);
            expect(await token.feeEndTime()).to.equal(newFeeEndTime);
        });

        it("should emit SetFeeEndTime event", async function () {
            const newFeeEndTime = Math.floor(Date.now() / 1000) + 7200;

            await expect(token.setFeeEndTime(newFeeEndTime))
                .to.emit(token, "SetFeeEndTime")
                .withArgs(newFeeEndTime);
        });

        it("should allow setting fee end time to past timestamp", async function () {
            const pastTime = Math.floor(Date.now() / 1000) - 3600; // 1 hour ago

            await token.setFeeEndTime(pastTime);
            expect(await token.feeEndTime()).to.equal(pastTime);
        });

        it("should allow setting fee end time to zero", async function () {
            await token.setFeeEndTime(0);
            expect(await token.feeEndTime()).to.equal(0);
        });

        it("should allow setting fee end time to very large value", async function () {
            const futureTime = Math.floor(Date.now() / 1000) + (365 * 24 * 3600); // 1 year from now

            await token.setFeeEndTime(futureTime);
            expect(await token.feeEndTime()).to.equal(futureTime);
        });

        it("should revert if non-owner tries to set fee end time", async function () {
            const newFeeEndTime = Math.floor(Date.now() / 1000) + 7200;

            await expect(
                token.connect(addr1).setFeeEndTime(newFeeEndTime)
            ).to.be.reverted;
        });

        it("should update fee end time multiple times", async function () {
            const firstTime = Math.floor(Date.now() / 1000) + 3600;
            const secondTime = Math.floor(Date.now() / 1000) + 7200;

            await token.setFeeEndTime(firstTime);
            expect(await token.feeEndTime()).to.equal(firstTime);

            await token.setFeeEndTime(secondTime);
            expect(await token.feeEndTime()).to.equal(secondTime);
        });
    });

    describe("setExcludeFromFee", function () {
        it("should allow owner to exclude address from fees", async function () {
            // Initially addr1 should not be excluded
            expect(await token.isExcludedFromFees(addr1.address)).to.equal(false);

            await token.setExcludeFromFee(addr1.address, true);
            expect(await token.isExcludedFromFees(addr1.address)).to.equal(true);
        });

        it("should allow owner to include address back to fees", async function () {
            // First exclude addr1
            await token.setExcludeFromFee(addr1.address, true);
            expect(await token.isExcludedFromFees(addr1.address)).to.equal(true);

            // Then include back
            await token.setExcludeFromFee(addr1.address, false);
            expect(await token.isExcludedFromFees(addr1.address)).to.equal(false);
        });

        it("should emit SetExcludeFromFee event when excluding", async function () {
            await expect(token.setExcludeFromFee(addr1.address, true))
                .to.emit(token, "SetExcludeFromFee")
                .withArgs(addr1.address, true);
        });

        it("should emit SetExcludeFromFee event when including", async function () {
            await expect(token.setExcludeFromFee(addr1.address, false))
                .to.emit(token, "SetExcludeFromFee")
                .withArgs(addr1.address, false);
        });

        it("should revert if non-owner tries to exclude address", async function () {
            await expect(
                token.connect(addr1).setExcludeFromFee(addr1.address, true)
            ).to.be.reverted;
        });

        it("should allow excluding multiple addresses", async function () {
            const [, , addr2, addr3] = await ethers.getSigners();

            await token.setExcludeFromFee(addr1.address, true);
            await token.setExcludeFromFee(addr2.address, true);
            await token.setExcludeFromFee(addr3.address, true);

            expect(await token.isExcludedFromFees(addr1.address)).to.equal(true);
            expect(await token.isExcludedFromFees(addr2.address)).to.equal(true);
            expect(await token.isExcludedFromFees(addr3.address)).to.equal(true);
        });

        it("should allow excluding zero address", async function () {
            await token.setExcludeFromFee(ethers.ZeroAddress, true);
            expect(await token.isExcludedFromFees(ethers.ZeroAddress)).to.equal(true);
        });

        it("should allow excluding contract address itself", async function () {
            const tokenAddress = await token.getAddress();

            await token.setExcludeFromFee(tokenAddress, true);
            expect(await token.isExcludedFromFees(tokenAddress)).to.equal(true);
        });

        it("should handle setting same status multiple times", async function () {
            // Set to true multiple times
            await token.setExcludeFromFee(addr1.address, true);
            await token.setExcludeFromFee(addr1.address, true);
            expect(await token.isExcludedFromFees(addr1.address)).to.equal(true);

            // Set to false multiple times
            await token.setExcludeFromFee(addr1.address, false);
            await token.setExcludeFromFee(addr1.address, false);
            expect(await token.isExcludedFromFees(addr1.address)).to.equal(false);
        });

        it("should verify owner is excluded by default", async function () {
            // Owner should be excluded from fees by default (set in constructor)
            expect(await token.isExcludedFromFees(owner.address)).to.equal(true);
        });

        it("should allow owner to include themselves in fees", async function () {
            // Owner is excluded by default
            expect(await token.isExcludedFromFees(owner.address)).to.equal(true);

            // Owner can include themselves
            await token.setExcludeFromFee(owner.address, false);
            expect(await token.isExcludedFromFees(owner.address)).to.equal(false);

            // And exclude again
            await token.setExcludeFromFee(owner.address, true);
            expect(await token.isExcludedFromFees(owner.address)).to.equal(true);
        });
    });

    describe("Fee Exclusion Integration", function () {
        beforeEach(async function () {
            // Ensure fees are active
            const currentTime = Math.floor(Date.now() / 1000);
            await token.setFeeEndTime(currentTime + 3600); // 1 hour from now

            // Give some tokens to addr1 for testing
            await token.mint(addr1.address, ethers.parseEther("10000"));
        });

        it("should not charge fees for excluded addresses when buying", async function () {
            // Exclude addr1 from fees
            await token.setExcludeFromFee(addr1.address, true);

            const transferAmount = ethers.parseEther("1000");
            const initialBalance = await token.balanceOf(addr1.address);

            // Simulate buy transaction (from pair to addr1)
            await token.connect(owner).transfer(addr1.address, transferAmount);

            // Should receive full amount without fees
            expect(await token.balanceOf(addr1.address)).to.equal(initialBalance + transferAmount);
        });

        it("should not charge fees for excluded addresses when selling", async function () {
            // Exclude addr1 from fees
            await token.setExcludeFromFee(addr1.address, true);

            const transferAmount = ethers.parseEther("1000");
            const initialBalance = await token.balanceOf(addr2.address);

            // Simulate sell transaction (from addr1 to pair)
            await token.connect(addr1).transfer(addr2.address, transferAmount);

            // Pair should receive full amount without fees
            expect(await token.balanceOf(addr2.address)).to.equal(initialBalance + transferAmount);
        });

        it("should not charge fees if either sender or receiver is excluded", async function () {
            const transferAmount = ethers.parseEther("1000");

            // Test 1: Exclude sender (addr1)
            await token.setExcludeFromFee(addr1.address, true);
            await token.setExcludeFromFee(addr2.address, false);

            const initialBalance1 = await token.balanceOf(addr2.address);
            await token.connect(addr1).transfer(addr2.address, transferAmount);
            expect(await token.balanceOf(addr2.address)).to.equal(initialBalance1 + transferAmount);

            // Test 2: Exclude receiver (pair)
            await token.setExcludeFromFee(addr1.address, false);
            await token.setExcludeFromFee(addr2.address, true);

            const initialBalance2 = await token.balanceOf(addr2.address);
            await token.connect(addr1).transfer(addr2.address, transferAmount);
            expect(await token.balanceOf(addr2.address)).to.equal(initialBalance2 + transferAmount);
        });
    });
});
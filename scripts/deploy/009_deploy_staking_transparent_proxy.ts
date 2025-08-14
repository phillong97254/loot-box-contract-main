import { ethers, upgrades, network, run } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Deploying StakingUpgradeable proxy with the account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const nftContractProxyAddress = "0xeA6eCBd1d08aFD02531cd6E47b0A33019fe1622C";
    const rewardTokenProxyAddress = "0x5950039B5a7786E5bdF1c6a9d135788942A3564e";
    const treasuryAddress = deployer.address;

    const initialLockPeriod = 86400;
    const initialRewardRate = 10;
    const initialMinStakeAmount = ethers.parseEther("100");

    if (!ethers.isAddress(nftContractProxyAddress) || nftContractProxyAddress === ethers.ZeroAddress) {
        console.error("❌ Invalid NFT Contract Proxy Address provided.");
        process.exit(1);
    }
    if (!ethers.isAddress(rewardTokenProxyAddress) || rewardTokenProxyAddress === ethers.ZeroAddress) {
        console.error("❌ Invalid Reward Token Proxy Address provided.");
        process.exit(1);
    }
    if (!ethers.isAddress(treasuryAddress) || treasuryAddress === ethers.ZeroAddress) {
        console.error("❌ Invalid Treasury Address provided.");
        process.exit(1);
    }

    console.log("\nDeploying StakingUpgradeable (V1) implementation and proxy...");

    const StakingUpgradeableFactory = await ethers.getContractFactory("contracts/v1/core/StakingUpgradeable.sol:StakingUpgradeable");

    const stakingProxy = await upgrades.deployProxy(
        StakingUpgradeableFactory,
        [
            nftContractProxyAddress,
            rewardTokenProxyAddress,
            initialLockPeriod,
            treasuryAddress,
            initialRewardRate,
            initialMinStakeAmount,
        ],
        {
            initializer: "initialize",
            kind: "transparent",
        }
    );

    await stakingProxy.waitForDeployment();
    const proxyAddress = await stakingProxy.getAddress();
    console.log(`StakingUpgradeable Proxy deployed to: ${proxyAddress}`);

    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log(`StakingUpgradeable Implementation (V1) deployed to: ${implementationAddress}`);

    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);
    console.log(`ProxyAdmin for StakingUpgradeable deployed to: ${adminAddress}`);

    console.log("\n=== Staking Deployment Summary ===");

    if (network.name !== "hardhat" && network.name !== "localhost" && process.env.BSCSCAN_API_KEY) {
        console.log("\nVerifying Staking contracts on Etherscan/BSCScan...");
        console.log("Waiting for 30 seconds before starting verification...");
        await new Promise(resolve => setTimeout(resolve, 30000));

        try {
            console.log(`Verifying Staking Implementation at ${implementationAddress}...`);
            await run("verify:verify", {
                address: implementationAddress,
                constructorArguments: [],
            });
            console.log("✓ Staking Implementation contract verified.");
        } catch (error) {
            console.error("Error verifying Staking implementation:", error);
        }

        try {
            console.log(`Verifying ProxyAdmin contract at ${adminAddress}...`);
            await run("verify:verify", { address: adminAddress });
            console.log("✓ ProxyAdmin contract verified.");
        } catch (error) {
            console.error("Error verifying ProxyAdmin contract:", error);
        }

        try {
            console.log(`Attempting to verify Staking Proxy at ${proxyAddress}...`);
            await run("verify:verify", { address: proxyAddress });
            console.log("✓ Staking Proxy contract verified/attempted.");
        } catch (error) {
            console.error("Error verifying Staking proxy:", error);
        }
        // ... (Log link BSCScan tương tự) ...
    }
    console.log("\n🎉 Staking Transparent Proxy deployment completed!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
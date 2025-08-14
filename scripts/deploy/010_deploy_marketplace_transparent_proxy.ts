import { ethers, upgrades, network, run } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Deploying MarketplaceUpgradeable proxy with the account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const initialTreasuryAddress = deployer.address;
    const initialMarketplaceFeePercent = 5;
    const initialNftContractAddress = "0xeA6eCBd1d08aFD02531cd6E47b0A33019fe1622C";

    if (!ethers.isAddress(initialNftContractAddress) || initialNftContractAddress === ethers.ZeroAddress) {
        console.error("❌ Invalid NFT Contract Proxy Address provided in deploy script.");
        process.exit(1);
    }
    if (!ethers.isAddress(initialTreasuryAddress) || initialTreasuryAddress === ethers.ZeroAddress) {
        console.error("❌ Invalid Initial Treasury Address provided.");
        process.exit(1);
    }

    console.log("\nDeploying MarketplaceUpgradeable (V1) implementation and proxy...");

    const MarketplaceUpgradeableFactory = await ethers.getContractFactory("contracts/v1/core/MarketplaceUpgradeable.sol:MarketplaceUpgradeable");

    const marketplaceProxy = await upgrades.deployProxy(
        MarketplaceUpgradeableFactory,
        [
            initialTreasuryAddress,
            initialMarketplaceFeePercent,
            initialNftContractAddress
        ],
        {
            initializer: "initialize",
            kind: "transparent",
        }
    );

    await marketplaceProxy.waitForDeployment();
    const proxyAddress = await marketplaceProxy.getAddress();
    console.log(`MarketplaceUpgradeable Proxy deployed to: ${proxyAddress}`);

    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log(`MarketplaceUpgradeable Implementation (V1) deployed to: ${implementationAddress}`);

    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);
    console.log(`ProxyAdmin for MarketplaceUpgradeable deployed to: ${adminAddress}`);

    console.log("\n=== Marketplace Deployment Summary ===");

    if (network.name !== "hardhat" && network.name !== "localhost" && process.env.BSCSCAN_API_KEY) {
        console.log("\nVerifying Marketplace contracts on Etherscan/BSCScan...");
        console.log("Waiting for 30 seconds before starting verification...");
        await new Promise(resolve => setTimeout(resolve, 30000));

        try {
            console.log(`Verifying Marketplace Implementation at ${implementationAddress}...`);
            await run("verify:verify", {
                address: implementationAddress,
                constructorArguments: [],
            });
            console.log("✓ Marketplace Implementation contract verified.");
        } catch (error) {
            console.error("Error verifying Marketplace implementation:", error);
        }

        try {
            console.log(`Verifying ProxyAdmin contract at ${adminAddress}...`);
            await run("verify:verify", { address: adminAddress });
            console.log("✓ ProxyAdmin contract verified.");
        } catch (error) {
            console.error("Error verifying ProxyAdmin contract:", error);
        }

        try {
            console.log(`Attempting to verify Marketplace Proxy at ${proxyAddress}...`);
            await run("verify:verify", { address: proxyAddress });
            console.log("✓ Marketplace Proxy contract verified/attempted.");
        } catch (error) {
            console.error("Error verifying Marketplace proxy:", error);
        }
    }
    console.log("\n🎉 Marketplace Transparent Proxy deployment completed!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
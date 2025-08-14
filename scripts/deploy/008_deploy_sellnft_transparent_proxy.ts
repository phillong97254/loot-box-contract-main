import { ethers, upgrades, network, run } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Deploying SellNFTUpgradeable proxy with the account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const nftContractAddress = "0xeA6eCBd1d08aFD02531cd6E47b0A33019fe1622C";
    const treasuryAddress = deployer.address;
    const initialPriceBNB = ethers.parseEther("0.001");
    const initialPriceToken = ethers.parseEther("1000");
    const acceptedTokenAddress = "0x5950039B5a7786E5bdF1c6a9d135788942A3564e";

    const initialRarityRates = [60, 85, 97, 100];
    const initialMaxRarityRateValue = 100;

    if (!ethers.isAddress(nftContractAddress) || nftContractAddress === ethers.ZeroAddress) {
        console.error("❌ Invalid NFT Contract Address provided in deploy script.");
        process.exit(1);
    }
    if (initialPriceToken > 0 && (!ethers.isAddress(acceptedTokenAddress) || acceptedTokenAddress === ethers.ZeroAddress)) {
        console.error("❌ Invalid Accepted Token Address provided for non-zero token price.");
        process.exit(1);
    }


    console.log("\nDeploying SellNFTUpgradeable (V1) implementation and proxy...");

    const SellNFTUpgradeableFactory = await ethers.getContractFactory("contracts/v1/core/SellNFTUpgradeable.sol:SellNFTUpgradeable");

    const sellNftProxy = await upgrades.deployProxy(
        SellNFTUpgradeableFactory,
        [
            nftContractAddress,
            treasuryAddress,
            initialPriceBNB,
            initialPriceToken,
            acceptedTokenAddress,
            initialRarityRates,
            initialMaxRarityRateValue,
        ],
        {
            initializer: "initialize",
            kind: "transparent",
        }
    );

    await sellNftProxy.waitForDeployment();
    const proxyAddress = await sellNftProxy.getAddress();
    console.log(`SellNFTUpgradeable Proxy deployed to: ${proxyAddress}`);

    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log(`SellNFTUpgradeable Implementation (V1) deployed to: ${implementationAddress}`);

    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);
    console.log(`ProxyAdmin for SellNFTUpgradeable deployed to: ${adminAddress}`);

    console.log("\n=== SellNFT Deployment Summary ===");

    if (network.name !== "hardhat" && network.name !== "localhost" && process.env.BSCSCAN_API_KEY) {
        console.log("\nVerifying SellNFT contracts on Etherscan/BSCScan...");
        console.log("Waiting for 30 seconds before starting verification...");
        await new Promise(resolve => setTimeout(resolve, 30000));

        try {
            console.log(`Verifying SellNFT Implementation at ${implementationAddress}...`);
            await run("verify:verify", {
                address: implementationAddress,
                constructorArguments: [],
            });
            console.log("✓ SellNFT Implementation contract verified.");
        } catch (error) {
            console.error("Error verifying SellNFT implementation:", error);
        }

        try {
            console.log(`Verifying ProxyAdmin contract at ${adminAddress}...`);
            await run("verify:verify", { address: adminAddress });
            console.log("✓ ProxyAdmin contract verified.");
        } catch (error) {
            console.error("Error verifying ProxyAdmin contract:", error);
        }

        try {
            console.log(`Attempting to verify SellNFT Proxy at ${proxyAddress}...`);
            await run("verify:verify", { address: proxyAddress });
            console.log("✓ SellNFT Proxy contract verified/attempted.");
        } catch (error) {
            console.error("Error verifying SellNFT proxy:", error);
        }
    }
    console.log("\n🎉 SellNFT Transparent Proxy deployment completed!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
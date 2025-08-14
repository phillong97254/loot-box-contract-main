import { ethers, upgrades, network, run } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Deploying NFTUpgradeable proxy with the account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const nftName = "BNW NFT";
    const nftSymbol = "BNW";
    const initialMaxLevel = 4;
    const initialBaseURI = "https://gray-intermediate-canid-418.mypinata.cloud/ipfs/";
    const initialOwner = deployer.address;

    console.log("\nDeploying NFTUpgradeable (V1) implementation and proxy...");

    const NFTUpgradeableFactory = await ethers.getContractFactory("contracts/v1/core/NFTUpgradeable.sol:NFTUpgradeable");

    const nftProxy = await upgrades.deployProxy(
        NFTUpgradeableFactory,
        [
            nftName,
            nftSymbol,
            initialMaxLevel,
            initialBaseURI,
            initialOwner,
        ],
        {
            initializer: "initialize",
            kind: "transparent",
        }
    );

    await nftProxy.waitForDeployment();
    const proxyAddress = await nftProxy.getAddress();
    console.log(`NFTUpgradeable Proxy deployed to: ${proxyAddress}`);

    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log(`NFTUpgradeable Implementation (V1) deployed to: ${implementationAddress}`);

    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);
    console.log(`ProxyAdmin for NFTUpgradeable deployed to: ${adminAddress}`);

    console.log("\n=== NFT Deployment Summary ===");
    console.log(JSON.stringify({
        network: network.name,
        nftProxyAddress: proxyAddress,
        nftImplementationAddressV1: implementationAddress,
        nftProxyAdminAddress: adminAddress,
        deployer: deployer.address,
        nftDetails: {
            name: nftName,
            symbol: nftSymbol,
            maxLevel: initialMaxLevel,
            baseURI: initialBaseURI,
            owner: initialOwner
        },
        deployedAt: new Date().toISOString()
    }, null, 2));

    if (network.name !== "hardhat" && network.name !== "localhost" && process.env.BSCSCAN_API_KEY) {
        console.log("\nVerifying NFT contracts on Etherscan/BSCScan...");
        console.log("Waiting for 30 seconds before starting verification to allow propagation...");
        await new Promise(resolve => setTimeout(resolve, 30000));

        try {
            console.log(`Verifying NFT Implementation contract at ${implementationAddress}...`);
            await run("verify:verify", {
                address: implementationAddress,
                constructorArguments: [],
            });
            console.log("✓ NFT Implementation contract verified.");
        } catch (error) {
            console.error("Error verifying NFT implementation contract:", error);
        }

        try {
            console.log(`Verifying ProxyAdmin contract at ${adminAddress}...`);
            await run("verify:verify", {
                address: adminAddress,
            });
            console.log("✓ ProxyAdmin contract verified.");
        } catch (error) {
            console.error("Error verifying ProxyAdmin contract (it might already be verified if it's a common OZ ProxyAdmin):", error);
        }

        console.log(`Attempting to verify NFT Proxy contract at ${proxyAddress}...`);
        try {
            await run("verify:verify", {
                address: proxyAddress,
            });
            console.log("✓ NFT Proxy contract (or its linkage) verified/attempted.");
        } catch (error) {
            console.error("Error verifying NFT proxy contract directly:", error);
        }

        console.log("\nVerification process complete. Please check BSCScan.");
        const explorerBaseUrl = network.name === 'bsc' ? 'bscscan.com' : 'testnet.bscscan.com';
        console.log(`NFT Proxy: https://${explorerBaseUrl}/address/${proxyAddress}#code`);
        console.log(`NFT Implementation: https://${explorerBaseUrl}/address/${implementationAddress}#code`);
        console.log(`NFT ProxyAdmin: https://${explorerBaseUrl}/address/${adminAddress}#code`);
    }

    console.log("\n🎉 NFT Transparent Proxy deployment using @openzeppelin/hardhat-upgrades completed!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
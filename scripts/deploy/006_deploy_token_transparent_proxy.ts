import { ethers, upgrades, network, run } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Deploying contracts with the account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const tokenName = "BNW Token";
    const tokenSymbol = "BNW";
    const buyFee = 0; // Example: 0%
    const sellFee = 0; // Example: 0%
    const feeEndTime = 0; // Example: No fee end time initially
    const maxSupply = ethers.parseEther("1000000000"); // 1 Billion tokens
    const initialSupply = ethers.parseEther("100000000"); // 100 Million tokens
    const owner = deployer.address; // Or a specific admin address

    console.log("\nDeploying TokenUpgradeable (V1) implementation and proxy...");

    // Assuming TokenUpgradeable.sol is in contracts/v1/core/
    const TokenUpgradeableFactory = await ethers.getContractFactory("contracts/v1/core/TokenUpgradeable.sol:TokenUpgradeable");

    const tokenProxy = await upgrades.deployProxy(
        TokenUpgradeableFactory,
        [
            tokenName,
            tokenSymbol,
            buyFee,
            sellFee,
            feeEndTime,
            maxSupply,
            initialSupply,
            owner,
        ],
        {
            initializer: "initialize",
            kind: "transparent",
        }
    );

    await tokenProxy.waitForDeployment();
    const proxyAddress = await tokenProxy.getAddress();
    console.log(`TokenUpgradeable Proxy deployed to: ${proxyAddress}`);

    const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log(`TokenUpgradeable Implementation (V1) deployed to: ${implementationAddress}`);

    const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);
    console.log(`ProxyAdmin for TokenUpgradeable deployed to: ${adminAddress}`);

    console.log("\n=== Deployment Summary ===");
    console.log(JSON.stringify({
        network: network.name,
        proxyAddress: proxyAddress,
        implementationAddressV1: implementationAddress,
        proxyAdminAddress: adminAddress,
        deployer: deployer.address,
        tokenDetails: {
            name: tokenName,
            symbol: tokenSymbol,
            maxSupply: ethers.formatEther(maxSupply),
            initialSupply: ethers.formatEther(initialSupply),
            owner: owner,
            buyFee: buyFee,
            sellFee: sellFee
        },
        deployedAt: new Date().toISOString()
    }, null, 2));


    if (network.name !== "hardhat" && network.name !== "localhost") {
        console.log("\nVerifying contracts on Etherscan/BSCScan...");
        console.log("Waiting for 30 seconds before starting verification to allow propagation...");
        await new Promise(resolve => setTimeout(resolve, 30000)); // 30 seconds delay

        try {
            console.log(`Verifying Implementation contract at ${implementationAddress}...`);
            await run("verify:verify", {
                address: implementationAddress,
                constructorArguments: [],
            });
            console.log("✓ Implementation contract verified.");
        } catch (error) {
            console.error("Error verifying implementation contract:", error);
        }

        try {
            console.log(`Verifying ProxyAdmin contract at ${adminAddress}...`);
            await run("verify:verify", {
                address: adminAddress,
            });
            console.log("✓ ProxyAdmin contract verified.");
        } catch (error) {
            console.error("Error verifying ProxyAdmin contract:", error);
        }

        console.log(`Attempting to verify Proxy contract at ${proxyAddress} (may be linked automatically by plugin)...`);
        try {
            await run("verify:verify", {
                address: proxyAddress,
            });
            console.log("✓ Proxy contract (or its linkage) verified/attempted.");
        } catch (error) {
            console.error("Error verifying proxy contract directly (this might be expected if plugin handles it or requires manual linking on Etherscan):", error);
        }

        console.log("\nVerification process complete. Please check BSCScan.");
        console.log(`Proxy: https://${network.name === 'bsc' ? 'bscscan.com' : 'testnet.bscscan.com'}/address/${proxyAddress}#code`);
        console.log(`Implementation: https://${network.name === 'bsc' ? 'bscscan.com' : 'testnet.bscscan.com'}/address/${implementationAddress}#code`);
        console.log(`ProxyAdmin: https://${network.name === 'bsc' ? 'bscscan.com' : 'testnet.bscscan.com'}/address/${adminAddress}#code`);
    }

    console.log("\n🎉 Token Transparent Proxy deployment using @openzeppelin/hardhat-upgrades completed!");
    console.log("\n📝 Next steps:");
    console.log(`   - Interact with the token proxy at: ${proxyAddress}`);
    console.log("   - Manage upgrades using the ProxyAdmin.");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
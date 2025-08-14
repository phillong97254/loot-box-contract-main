import { ethers, upgrades, network, run } from "hardhat";
import { BaseContract } from "ethers";

interface IStakingV2 extends BaseContract {
    getVersion(): Promise<string>;
}

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Upgrading contracts with the account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const PROXY_ADDRESS = "0xD71F0555a876B8Da3641EFe6794D261fF1616E92";

    if (!PROXY_ADDRESS) {
        console.error("❌ PROXY_ADDRESS is not set. Please edit the script and provide the correct proxy address.");
        process.exit(1);
    }
    if (!ethers.isAddress(PROXY_ADDRESS)) {
        console.error(`❌ Invalid PROXY_ADDRESS: ${PROXY_ADDRESS}`);
        process.exit(1);
    }

    console.log(`\nProxy address to upgrade: ${PROXY_ADDRESS}`);

    const StakingUpgradeableV2Factory = await ethers.getContractFactory("contracts/v2/core/StakingUpgradeableV2.sol:StakingUpgradeableV2");
    console.log("Successfully fetched StakingUpgradeableV2 factory.");

    console.log("\nPreparing to upgrade proxy...");

    const upgradedStakingProxy = await upgrades.upgradeProxy(
        PROXY_ADDRESS,
        StakingUpgradeableV2Factory,
        {
            kind: "transparent"
        }
    );

    // Wait for 5 block confirmations after the upgrade
    console.log("Waiting for 5 block confirmations...");
    await upgradedStakingProxy.deploymentTransaction()?.wait(5);

    const upgradedProxyAddress = await upgradedStakingProxy.getAddress();

    console.log(`StakingUpgradeable has been upgraded successfully!`);
    console.log(`Proxy address (unchanged): ${upgradedProxyAddress}`);

    const newImplementationAddress = await upgrades.erc1967.getImplementationAddress(upgradedProxyAddress);
    console.log(`New Implementation (V2) address: ${newImplementationAddress}`);

    const adminAddress = await upgrades.erc1967.getAdminAddress(upgradedProxyAddress);
    console.log(`ProxyAdmin address (unchanged): ${adminAddress}`);

    try {
        const stakingV2 = StakingUpgradeableV2Factory.attach(upgradedProxyAddress) as unknown as IStakingV2;
        const version = await stakingV2.getVersion();
        console.log(`Version of upgraded contract (at proxy address): ${version}`);
        if (version.toLowerCase() !== "v2.0.0" && version.toLowerCase() !== "2.0.0") {
            console.warn(`Warning: Version mismatch. Expected something like "v2.0.0", got "${version}"`);
        }
    } catch (e) {
        console.log("Could not call getVersion() on the upgraded contract, or function does not exist in V2.");
    }

    if (network.name !== "hardhat" && network.name !== "localhost" && process.env.BSCSCAN_API_KEY) {
        console.log("\nVerifying new implementation contract (V2) on Etherscan/BSCScan...");
        console.log("Waiting for 60 seconds before starting verification to allow propagation...");
        await new Promise(resolve => setTimeout(resolve, 60000)); // Increased to 60 seconds

        try {
            await run("verify:verify", {
                address: newImplementationAddress,
                constructorArguments: [],
            });
            console.log("✓ New Implementation (V2) contract verified.");
            console.log(`Implementation V2: https://${network.name === 'bsc' ? 'bscscan.com' : 'testnet.bscscan.com'}/address/${newImplementationAddress}#code`);

        } catch (error) {
            console.error("Error verifying new implementation (V2) contract:", error);
            console.log("\nIf verification failed, you can try to verify manually using:");
            console.log(`npx hardhat verify --network ${network.name} ${newImplementationAddress}`);
        }
    } else if (network.name !== "hardhat" && network.name !== "localhost") {
        console.log("\nBSCScan API key not found. Skipping automatic verification of V2 implementation.");
        console.log(`Manually verify V2 implementation at: ${newImplementationAddress}`);
    }

    console.log("\n🎉 Upgrade to V2 completed!");
    console.log("Please test all functionalities thoroughly on the upgraded proxy.");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
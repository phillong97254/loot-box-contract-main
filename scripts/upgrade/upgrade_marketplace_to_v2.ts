import { ethers, upgrades, network, run } from "hardhat";

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log(`Upgrading Marketplace with account: ${deployer.address}`);
    console.log(`Network: ${network.name}`);

    const PROXY_ADDRESS = "0x8550B9889E8BD397DfC31CA7a59d0253a5C37f86";

    if (!ethers.isAddress(PROXY_ADDRESS)) {
        console.error(`Invalid proxy address: ${PROXY_ADDRESS}`);
        process.exit(1);
    }

    const MarketplaceV2Factory = await ethers.getContractFactory("contracts/v2/core/MarketplaceUpgradeableV2.sol:MarketplaceUpgradeableV2");
    console.log("Factory loaded");

    const upgradedProxy = await upgrades.upgradeProxy(PROXY_ADDRESS, MarketplaceV2Factory);
    const upgradedAddress = await upgradedProxy.getAddress();

    console.log(`MarketplaceUpgradeable upgraded at proxy: ${upgradedAddress}`);
    const implementation = await upgrades.erc1967.getImplementationAddress(upgradedAddress);
    const admin = await upgrades.erc1967.getAdminAddress(upgradedAddress);

    console.log(`New Implementation Address: ${implementation}`);
    console.log(`Proxy Admin Address: ${admin}`);

    try {
        const version = await MarketplaceV2Factory.attach(upgradedAddress).getVersion();
        console.log(`Version: ${version}`);
    } catch {
        console.warn("getVersion() not found or failed");
    }

    if (network.name !== "hardhat" && process.env.BSCSCAN_API_KEY) {
        console.log("Verifying Marketplace V2 on block explorer...");
        await new Promise(res => setTimeout(res, 30000));
        await run("verify:verify", {
            address: implementation,
            constructorArguments: [],
        });
        console.log("Verified Marketplace V2");
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});

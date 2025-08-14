import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";
import { ethers } from "hardhat";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
    const { deployments, getNamedAccounts } = hre;
    const { deploy } = deployments;
    const { deployer } = await getNamedAccounts();
    const nonce = await ethers.provider.getTransactionCount(deployer);

    console.log("Deploying Sell NFT contract...");
    console.log("Deployer address:", deployer);

    const marketplaceDeployment = await deploy("Marketplace", {
        contract: "contracts/v0/core/Marketplace.sol:Marketplace",
        from: deployer,
        nonce,
        args: [
            "0xd9159d8085117044d72C3f98c4e8377c40E51D22",
            5,
            "0x784332E88e783620E3c0dB286DdF8e4302692979"
        ],
        gasLimit: 10_000_000,
        log: true,
        waitConfirmations: 5,
    });

    console.log(`Marketplace contract deployed to: ${marketplaceDeployment.address}`);
    console.log(`Transaction hash: ${marketplaceDeployment.transactionHash}`);
    console.log(`Gas used: ${marketplaceDeployment.receipt?.gasUsed}`);

    // Verify deployment
    const marketplaceContract = await ethers.getContractAt("Marketplace", marketplaceDeployment.address);
    console.log("Verifying deployment...");
    console.log("Treasury:", await marketplaceContract.treasury());
    console.log("Marketplace Fee:", await marketplaceContract.marketplaceFee());
};

func.tags = ["marketplace"];
func.dependencies = [];
export default func;
import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";
import { ethers } from "hardhat";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
    const { deployments, getNamedAccounts } = hre;
    const { deploy } = deployments;
    const { deployer } = await getNamedAccounts();
    const nonce = await ethers.provider.getTransactionCount(deployer);

    console.log("Deploying NFT contract...");
    console.log("Deployer address:", deployer);

    const nftDeployment = await deploy("NFT", {
        contract: "contracts/v0/core/NFT.sol:NFT",
        from: deployer,
        args: [
            "BNW NFT",
            "BNWNFT",
            "https://api.bnwnetwork.com/metadata/",
            deployer, // owner
        ],
        gasLimit: 10_000_000,
        log: true,
        waitConfirmations: 5,
    });

    console.log(`NFT contract deployed to: ${nftDeployment.address}`);
    console.log(`Transaction hash: ${nftDeployment.transactionHash}`);
    console.log(`Gas used: ${nftDeployment.receipt?.gasUsed}`);

    // Verify deployment
    const nftContract = await ethers.getContractAt("NFT", nftDeployment.address);
    console.log("Verifying deployment...");
    console.log("NFT Name:", await nftContract.name());
    console.log("NFT Symbol:", await nftContract.symbol());
    console.log("Max Level:", await nftContract.maxLevel());
    console.log("Base URI:", await nftContract.baseURI());
    console.log("Owner:", await nftContract.owner());
    console.log("Current Index:", await nftContract.currentIndex());
};

func.tags = ["nft"];
func.dependencies = []; // No dependencies, can deploy independently
export default func;
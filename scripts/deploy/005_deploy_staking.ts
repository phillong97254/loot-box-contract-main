import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";
import { ethers } from "hardhat";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
    const { deployments, getNamedAccounts } = hre;
    const { deploy } = deployments;
    const { deployer } = await getNamedAccounts();
    const nonce = await ethers.provider.getTransactionCount(deployer);

    console.log("Deploying Staking contract...");
    console.log("Deployer address:", deployer);

    const stakingDeployment = await deploy("Staking", {
        contract: "contracts/v0/core/Staking.sol:Staking",
        from: deployer,
        nonce,
        args: [
            "0x784332E88e783620E3c0dB286DdF8e4302692979",
            "0x984B92D841DB6201E3819fFAaBDeF021F805c34d",
            86400,
            "0xd9159d8085117044d72C3f98c4e8377c40E51D22",
            10,
            ethers.parseEther("1000")
        ],
        gasLimit: 10_000_000,
        log: true,
        waitConfirmations: 5,
    });

    console.log(`Staking contract deployed to: ${stakingDeployment.address}`);
    console.log(`Transaction hash: ${stakingDeployment.transactionHash}`);
    console.log(`Gas used: ${stakingDeployment.receipt?.gasUsed}`);

    // Verify deployment
    const stakingContract = await ethers.getContractAt("Staking", stakingDeployment.address);
    console.log("Verifying deployment...");
    console.log("NFT:", await stakingContract.nft());
    console.log("Token:", await stakingContract.token());
    console.log("Lock Period:", await stakingContract.lockPeriod());
    console.log("Treasury:", await stakingContract.treasury());
    console.log("Reward Rate:", await stakingContract.rewardRate());
    console.log("Min Stake Amount:", await stakingContract.minStakeAmount());
};

func.tags = ["staking"];
// func.dependencies = ["nft", "token"];
export default func;
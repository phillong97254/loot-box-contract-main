import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";
import { ethers } from "hardhat";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
    const { deployments, getNamedAccounts } = hre;
    const { deploy } = deployments;
    const { deployer } = await getNamedAccounts();
    const nonce = await ethers.provider.getTransactionCount(deployer);

    const deployment = await deploy("Token", {
        contract: "contracts/v0/core/Token.sol:Token",
        from: deployer,
        nonce,
        args: [
            "BNW Token",
            "BNW",
            0,
            0,
            0,
            hre.ethers.parseEther("1000000000"), // 1B total supply
            hre.ethers.parseEther("100000000"), // 100M initial supply
        ],
        gasLimit: 10_000_000,
        log: true,
        waitConfirmations: 5,
    });

    console.log(`Token deployed to: ${deployment.address}`);
};

func.tags = ["core", "token"];
export default func;
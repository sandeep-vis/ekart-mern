


import { User } from "../models/userModel.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { verifyEmail } from "../emailVerify/verifyEmail.js";
import { Session } from "../models/sessionModel.js";
import { sendOTPMail } from "../emailVerify/sendOTPMail.js";


export const register = async (req, res) => {
    try {
        const { firstName, lastName, email, password } = req.body;
        if (!firstName || !lastName || !email || !password) {
            res.status(400).json({
                success: false,
                message: 'All field are required'
            })
        }
        const user = await User.findOne({ email })
        if (user) {
            res.status(400).json({
                success: false,
                message: 'User already exists'
            })
        }
        const hashedPassword = await bcrypt.hash(password, 10) //bcrypt use here  
        const newUser = await User.create({
            firstName,
            lastName,
            email,
            password: hashedPassword  // pasword hashed
        })
        const token = jwt.sign({ id: newUser._id }, process.env.SECRET_KEY, { expiresIn: '10m' })
        verifyEmail(token, email) // send email here
        newUser.token = token
        await newUser.save()
        return res.status(201).json({
            success: true,
            message: 'User registered successfully',
            user: newUser
        })
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        })

    }
}

export const verify = async (req, res) => {
    try {
        const authHeader = req.headers.authorization
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            res.status(400).json({
                success: false,
                message: 'Authorization token is missing or invalid'
            })
        }
        const token = authHeader.split(" ")[1] // [Bearer, hsdfb4dg5hhb5]
        let decoded
        try {
            decoded = jwt.verify(token, process.env.SECRET_KEY)
        } catch (error) {
            if (error.name === "TokenExpiredError") {
                return res.status(400).json({
                    success: false,
                    message: "The Registration token has expired"
                })
            }
            return res.status(400).json({
                success: false,
                message: "Token Verification failed"
            })
        }
        const user = await User.findById(decoded.id)
        if (!user) {
            return res.status(400).json({
                success: false,
                message: 'User not found'
            })
        }
        user.token = null;
        user.isVerified = true
        await user.save()
        return res.status(200).json({
            success: true,
            message: "Email verified successfully"
        })
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        })

    }
}


export const reVerify = async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email })
        if (!user) {
            return res.status(400).json({
                success: false,
                message: "User not find"
            })
        }
        const token = jwt.sign({ id: user._id }, process.env.SECRET_KEY, { expiresIn: '10m' })
        verifyEmail(token, email) // send email here
        user.token = token
        await user.save()
        return res.status(200).json({
            success:true,
            message:"Verification email send again successfully",
            token: user.token
        })
    } catch (error) {
        return res.status(500).json({
            success:false,
            message:error.message 
        })

    }
}


export const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            })
        }
        const exisitingUser = await User.findOne({ email })
        if (!exisitingUser) {
            return res.status(400).json({
                success: false, 
                message: "User not exists"
            })
        }
        const isPasswordValid = await bcrypt.compare(password, exisitingUser.password)
        if (! isPasswordValid) {
            return res.status(400).json({
                success: false,
                message: "Invalid Credentials"
            })
        }

        //check if user is verified 
        if (!exisitingUser.isVerified == true) {
            return res.status(400).json({
                success: false,
                message: "Verify your account than login"
            })
        }

      
        //Generate tokens
        const accessToken = jwt.sign({ id: exisitingUser._id }, process.env.SECRET_KEY, { expiresIn: "10d" })
        const refreshToken = jwt.sign({ id: exisitingUser._id }, process.env.SECRET_KEY, { expiresIn: "30d" })

        exisitingUser.isLoggedIn = true;
        await exisitingUser.save()


          // check for existing session and delete it
        const existingSession = await Session.findOne({ userId: exisitingUser._id });
        if (existingSession) {
            await Session.deleteOne({ userId: exisitingUser._id })
        }


        
        //create a new session
        await Session.create({ userId: exisitingUser._id })
        return res.status(200).json({
            success:true,
            message:`Welcome back ${exisitingUser.firstName}`,
            accessToken,
            refreshToken
        })

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
}


export const logout = async (req, res) => {
    try {
        const userId = req.user._id;

        await Session.deleteMany({userId:userId });
        await User.findByIdAndUpdate(userId, { isLoggedIn: false })
        return res.status(200).json({
            success: true,
            message: "Logged out successfully"
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
}



export const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email,})
        if (!user) {
            return res.status(400).json({
                success: false,
                message: "User not found"
            })
        }
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiry = new Date(Date.now() + 10 * 60 * 1000) // 10 minuts

        user.otp = otp;
        user.otpExpiry = expiry;
        await user.save()
        await sendOTPMail(email, otp);
        return res.status(200).json({
            success:true,
            message:"OTP sent successfully"
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
}


export const verifyOTP = async(req, res)=>{
    try {
        const {otp} = req.body;
        const email = req.params.email
        if(!otp){
            return res.status(400).json({
                success:false,
                message:'Otp is required'
            })
        }
        const user = await User.findOne({email})
        if(!user){
            return res.status(400).json({
                success: false,
                message: 'User not find'
            })
        }
        if (!user.otp || !user.otpExpiry){
            return res.status(400)({
                success:false,
                message:'Otp is not generated or already verified'
            })
        }
        if(user.otpExpiry < new Date()){
            return res.status(400).json({
                success: false,
                message:'Otp has expired please request a new one'
            })
        }
        if(otp !== user.otp){
            return res.status(400).json({
                success:false,
                message: 'Otp is invalid'
            })
        }
        user.otp = null 
        user.otpExpiry = null
        await user.save()
        return res.status(200).json({
            success:true,
            message:'Otp verified successfully'
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message
        })
    }
}


export const changePassword = async(req, res)=>{
    try {
        const {newPassword, confirmPassword} = req.body;
        const {email} = req.params
        const user = await User.findOne({email})
        if(!user){
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            })
        }
        if(newPassword !== confirmPassword){
            return res.status(400).json({
                success:false,
                message:"password do not match"
            })
        }
        if(!newPassword || !confirmPassword){
            return res.status(400).json({
                success:false,
                message:"Password do not match"
            })
        }
        const hashedPassword = await bcrypt.hash(newPassword, 10)
        user.password = hashedPassword
        await user.save()
        return res.status(200).json({
            success:true,
            message:"Password changed successfully"
        })
    } catch(error){
         return res.status(500).json({
            success: false,
            message: error.message
        })

    }
}

export const allUser = async(_, res)=>{ 
    try {
        const users = await User.find()
        return res.status(200).json({
            success:true,
            users
        })
    } catch (error) {
        return res.status(500).json({
            success: false,
            message:error.message
        })
    }
}

export const getUserById = async(req, res)=>{
    try {
        const {userId} = req.params; //extract userId from params
        const user = await User.findById(userId).select("-password -otp -otpExpiry -token")  // password otp toekn this is used for not show
        if(!user){
            return re.status(404).json({
                success:false,
                message:"User not found"
            })
        }
        res.status(200).json({
            success:true,
            user,
        })

    } catch (error){
        return res.status(500).json({
            success:false,
            message:error.message
        })
    }
}

import nodemailer from "nodemailer";
import 'dotenv/config';

export const sendOTPMail = async (email, otp) => {
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.MAIL_USER,
            pass: process.env.Mail_PASS
        }
    });

    const mailConfigurations = {
        from: process.env.MAIL_USER,
        to: email,
        subject: 'Password Reset OTP',
        html: `<p>Your OTP for password reset is:<b>${otp}</b></p>`
    };

    transporter.sendMail(mailConfigurations, function (error, info) {
        if (error) throw Error(error); z
        console.log('Otp Sent Successfully');
        console.log(info);
    });


}

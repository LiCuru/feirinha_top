import { prisma } from '../src/config/database';
import bcrypt from 'bcryptjs';

async function resetPassword() {
    const email = process.argv[2];
    const newPassword = process.argv[3];
    
    if (!email || !newPassword) {
        console.log('Usage: npx ts-node scripts/reset-password.ts <email> <newPassword>');
        process.exit(1);
    }
    
    console.log('Finding user...');
    const user = await prisma.usuario.findUnique({
        where: { email }
    });
    
    if (!user) {
        console.log('❌ User not found!');
        process.exit(1);
    }
    
    console.log('User found:', user.id);
    console.log('Hashing new password...');
    const hash = await bcrypt.hash(newPassword, 10);
    
    console.log('Creating new password record...');
    await prisma.usuarioPassword.create({
        data: {
            usuario_id: user.id,
            senha_hash: hash,
            created_by: user.id,
            is_one_time: false,
        }
    });
    
    console.log('✅ Password reset successfully!');
    console.log('You can now log in with the new password.');
    
    await prisma.$disconnect();
}

resetPassword().catch(console.error);

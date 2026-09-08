<template>
    <n-dialog-provider>
        <!-- Custom upload flow: we manually call imagensStore.uploadImagem to ensure Authorization header -->
        <div class="container">
            <input
              ref="fileInputRef"
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp"
              @change="onFileSelect"
              style="display:none" />
            <n-button @click="triggerFileInput" :loading="isUploading">Adicionar Foto</n-button>
        </div>
    </n-dialog-provider>
</template>
<script lang="ts">
import { defineComponent, ref } from 'vue';
import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore';
import { useImagensStore } from '../stores/ImagensStore';
import { useMessage } from 'naive-ui';
import ENDERECO_DE_REDE_DA_API from '../environment/environment';
import { useAuthStore } from '../stores/AuthStore';

export default defineComponent({
    props:{
        produto_id: {
            type: String,
            required: true
        }
    },
    setup() {
    const uploadRef = ref(null); // retained (unused now) in case future revert needed
    const fileInputRef = ref<HTMLInputElement | null>(null);
    const isUploading = ref(false);
        const telaPrincipalStore = useTelaPrincipalStore();
        const imagensStore = useImagensStore();
    const authStore = useAuthStore();
        const message = useMessage();

        let text = telaPrincipalStore.telaPrincipal;
        let produto_id = text.slice(7);

    const endereco_da_api = `${ENDERECO_DE_REDE_DA_API}/imagens`; // kept for potential display/logging

        // Frontend file validation function
        const validateImageFile = (file: File): { isValid: boolean; errors: string[] } => {
            const errors: string[] = [];
            
            // Check file size (10MB limit — o servidor reduz a foto ao guardar)
            if (file.size > 3 * 1024 * 1024) {
                errors.push('Arquivo muito grande. Tamanho máximo: 10MB');
            }
            
            // Check minimum file size
            if (file.size < 100) {
                errors.push('Arquivo muito pequeno ou corrompido');
            }
            
            // Check file type
            const allowedTypes = [
                'image/jpeg',
                'image/jpg', 
                'image/png',
                'image/gif',
                'image/webp'
            ];
            
            if (!allowedTypes.includes(file.type)) {
                errors.push('Tipo de arquivo inválido. Use apenas: JPEG, PNG, GIF, WebP');
            }
            
            // Check filename
            if (!file.name || file.name.length > 255) {
                errors.push('Nome de arquivo inválido');
            }
            
            // Check for dangerous extensions
            const dangerousExtensions = ['.php', '.asp', '.jsp', '.js', '.html', '.htm', '.exe', '.bat', '.cmd', '.svg'];
            const filename = file.name.toLowerCase();
            if (dangerousExtensions.some(ext => filename.includes(ext))) {
                errors.push('Tipo de arquivo não permitido por motivos de segurança');
            }
            
            // Check file extension matches MIME type
            const extension = filename.split('.').pop();
            const typeExtensionMap: { [key: string]: string[] } = {
                'image/jpeg': ['jpg', 'jpeg'],
                'image/jpg': ['jpg', 'jpeg'],
                'image/png': ['png'],
                'image/gif': ['gif'],
                'image/webp': ['webp']
            };
            
            const expectedExtensions = typeExtensionMap[file.type] || [];
            if (extension && !expectedExtensions.includes(extension)) {
                errors.push('Extensão do arquivo não corresponde ao tipo de imagem');
            }
            
            return { isValid: errors.length === 0, errors };
        };

        const handleBeforeUpload = (data: { file: { file: File } }) => {
            const validation = validateImageFile(data.file.file);
            
            if (!validation.isValid) {
                // Show validation errors
                message.error('Arquivo inválido');
                validation.errors.forEach(error => {
                    message.warning(error);
                });
                
                // Reset the upload component to make it clickable again
                setTimeout(() => {
                    if (uploadRef.value) {
                        // Try to clear the upload component's internal state
                        const uploadComponent = uploadRef.value as { clear?: () => void };
                        uploadComponent.clear?.();
                    }
                    
                    // Also clear the file input manually as backup
                    const uploadElement = document.querySelector('.n-upload input[type="file"]') as HTMLInputElement;
                    if (uploadElement) {
                        uploadElement.value = '';
                        // Trigger change event to reset component state
                        uploadElement.dispatchEvent(new Event('change'));
                    }
                }, 10);
                
                return false; // Still prevent the upload, but we'll handle reset above
            }
            
            return true; // Allow upload
        };

        const triggerFileInput = () => {
            if (!authStore.sessionToken) {
                message.error('Você precisa estar logado.');
                return;
            }
            fileInputRef.value?.click();
        };

        const resetInput = () => {
            if (fileInputRef.value) fileInputRef.value.value = '';
        };

        const onFileSelect = async (e: Event) => {
            const input = e.target as HTMLInputElement;
            if (!input.files || input.files.length === 0) return;
            const file: File = input.files[0] as File;

            const validation = validateImageFile(file);
            if (!validation.isValid) {
                message.error('Arquivo inválido');
                validation.errors.forEach(err => message.warning(err));
                resetInput();
                return;
            }
            isUploading.value = true;
            try {
                // produto_id from prop extraction above
                const result = await imagensStore.uploadImagem(Number(produto_id), file as File);
                if (result.success) {
                    message.success('Imagem enviada com sucesso!');
                    await imagensStore.getImagensByProdutoId(produto_id);
                } else {
                    message.error(result.error || 'Falha ao enviar imagem');
                    if (Array.isArray(result.details)) {
                        (result.details as string[]).forEach((d) => message.warning(d));
                    }
                }
            } catch (err) {
                console.error('Erro no upload:', err);
                message.error('Erro de conexão no upload');
            } finally {
                isUploading.value = false;
                resetInput();
            }
        };

        return {
            uploadRef,
            fileInputRef,
            triggerFileInput,
            onFileSelect,
            handleBeforeUpload, // retained if needed externally, though validation moved inline
            isUploading,
            endereco_da_api
        }
    }
})

</script>
<style scoped lang='sass'>
.container
    display: flex
    justify-content: center
</style>
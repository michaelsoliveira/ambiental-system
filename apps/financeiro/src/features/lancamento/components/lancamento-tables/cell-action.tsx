'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Copy, CreditCard, Edit, Loader2, Trash } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { AlertModal } from '@/components/modal/alert-modal';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuthContext } from '@/context/AuthContext';

interface CellActionProps {
  data: any;
  onEdit?: (data: any) => void;
}

export const CellAction: React.FC<CellActionProps> = ({ data, onEdit }) => {
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [isPaying, setIsPaying] = useState(false);
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { client } = useAuthContext();
  const queryClient = useQueryClient();
  
  const onConfirm = async () => {
    if (!slug) {
      toast.error('Organização não encontrada')
      return
    }
    try {
      setLoading(true)
      await client.delete(
        `/organizations/${slug}/financeiro/lancamentos/${data.id}`,
      )
      toast.success('Lançamento excluído com sucesso!')
      router.refresh()
    } catch (error: any) {
      const message =
        error?.response?.data?.message ?? error?.message ?? 'Erro ao excluir lançamento'
      toast.error(message)
    } finally {
      setLoading(false);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["lancamentos"] })
    }
  };

  const handleDuplicate = async () => {
    if (!slug) {
      toast.error('Organização não encontrada')
      return
    }
    try {
      await client.post(
        `/organizations/${slug}/financeiro/lancamentos/${data.id}/duplicate`,
      )
      toast.success('Lançamento duplicado com sucesso!')
      router.refresh();
      queryClient.invalidateQueries({ queryKey: ["lancamentos"] })
    } catch (error: any) {
      const message =
        error?.response?.data?.message ?? 'Erro ao duplicar lançamento'
      toast.error(message)
    }
  };

  const handleEdit = () => {
    if (onEdit) {
      onEdit(data);
    }
  };

  const formatDate = (value?: string | null) => {
    if (!value) return 'N/A';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  };

  const handleOpenPayment = () => {
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod(data.forma_pagamento || 'PIX');
    setPaymentOpen(true);
  };

  const handlePayment = async () => {
    if (!slug || !paymentDate || isPaying) return;

    try {
      setIsPaying(true);
      const formData = new FormData();
      formData.append(
        'data',
        JSON.stringify({
          pago: true,
          status_lancamento: 'PAGO',
          data_pagamento: paymentDate,
          forma_pagamento: paymentMethod,
        }),
      );

      const response = await client.put(
        `organizations/${slug}/financeiro/lancamentos/${data.id}`,
        formData,
      );

      toast.success(response.data?.message || 'Pagamento registrado com sucesso!');
      setPaymentOpen(false);
      router.refresh();
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao registrar pagamento');
    } finally {
      setIsPaying(false);
    }
  };

  const isPaid = data.pago || data.status_lancamento === 'PAGO';

  return (
    <>
      <AlertModal
        isOpen={open}
        onClose={() => setOpen(false)}
        onConfirm={onConfirm}
        loading={loading}
      />

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar pagamento</DialogTitle>
            <DialogDescription>
              Confira as informações do lançamento e informe a data em que o pagamento foi realizado.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 rounded-md border bg-muted/30 p-4 text-sm">
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Descrição</span><span className="text-right font-medium">{data.descricao || 'N/A'}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Parceiro</span><span className="text-right font-medium">{data.parceiro_nome || 'N/A'}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Valor</span><span className="text-right font-medium">{Number(data.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span></div>
            <div className="flex justify-between gap-4"><span className="text-muted-foreground">Vencimento</span><span className="text-right font-medium">{formatDate(data.data_vencimento)}</span></div>
          </div>

          <div className="grid gap-2">
            <label htmlFor={`payment-date-${data.id}`} className="text-sm font-medium">Data do pagamento</label>
            <Input
              id={`payment-date-${data.id}`}
              type="date"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
              required
            />
          </div>

          <div className="grid gap-2">
            <label htmlFor={`payment-method-${data.id}`} className="text-sm font-medium">Forma de pagamento</label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
              <SelectTrigger id={`payment-method-${data.id}`} className="w-full">
                <SelectValue placeholder="Selecione a forma de pagamento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PIX">PIX</SelectItem>
                <SelectItem value="BOLETO">Boleto</SelectItem>
                <SelectItem value="CARTAO_CREDITO">Cartão de crédito</SelectItem>
                <SelectItem value="CARTAO_DEBITO">Cartão de débito</SelectItem>
                <SelectItem value="TRANSFERENCIA">Transferência bancária</SelectItem>
                <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                <SelectItem value="OUTRO">Outro</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentOpen(false)} disabled={isPaying}>Cancelar</Button>
            <Button onClick={handlePayment} disabled={!paymentDate || isPaying}>
              {isPaying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <TooltipProvider>
        <div 
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {!isPaid && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 text-green-600 hover:text-green-600" onClick={handleOpenPayment}>
                  <span className="sr-only">Registrar pagamento</span>
                  <CreditCard className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Registrar pagamento</TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0" onClick={handleEdit}>
                <span className="sr-only">Editar lançamento</span>
                <Edit className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Editar</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0" onClick={handleDuplicate}>
                <span className="sr-only">Duplicar lançamento</span>
                <Copy className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Duplicar</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                className="h-8 w-8 p-0 text-red-600 hover:text-red-600"
                onClick={() => setOpen(true)}
                disabled={loading}
              >
                <span className="sr-only">Excluir lançamento</span>
                <Trash className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Excluir</TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
    </>
  );
};

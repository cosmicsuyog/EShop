'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import React from 'react';
import { authApi } from '../../app/lib/authApi';
import { countries } from '../../app/utils/shopCatalog';

export type ShippingAddress = {
  id: string;
  label: string;
  name: string;
  street: string;
  city: string;
  zipCode: string;
  country: string;
  isDefault: boolean;
};

type AddressForm = Omit<ShippingAddress, 'id' | 'isDefault'> & { isDefault: string };

const emptyAddress: AddressForm = {
  label: 'Home', name: '', street: '', city: '', zipCode: '', country: 'India', isDefault: 'false',
};

const fetchAddresses = async (): Promise<ShippingAddress[]> => {
  const { data } = await authApi.get<{ addresses?: ShippingAddress[] }>('/api/shipping-addresses');
  return data.addresses ?? [];
};

export function ShippingAddressSection() {
  const queryClient = useQueryClient();
  const addresses = useQuery({ queryKey: ['shipping-addresses'], queryFn: fetchAddresses });
  const [showModal, setShowModal] = React.useState(false);
  const form = useForm<AddressForm>({ defaultValues: emptyAddress });
  const saveAddress = useMutation({
    mutationFn: async (values: AddressForm) => {
      const { data } = await authApi.post('/api/add-address', { ...values, isDefault: values.isDefault === 'true' });
      return data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['shipping-addresses'] });
      form.reset(emptyAddress);
      setShowModal(false);
    },
  });
  const deleteAddress = useMutation({
    mutationFn: (id: string) => authApi.delete(`/api/delete-address/${encodeURIComponent(id)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shipping-addresses'] }),
  });

  if (addresses.isLoading) return <section className="profile-panel"><p>Loading your shipping addresses...</p></section>;
  if (addresses.isError) return <section className="profile-panel"><p className="profile-error">We could not load your addresses. Please try again.</p></section>;
  const addressData = addresses.data ?? [];

  return (
    <section className="profile-panel" aria-labelledby="shipping-addresses-title">
      <div className="profile-panel-heading">
        <div><p className="catalog-eyebrow">DELIVERY</p><h2 id="shipping-addresses-title">Shipping addresses</h2></div>
        <button type="button" className="profile-primary-button" onClick={() => setShowModal(true)}>Add address</button>
      </div>
      {showModal && (
        <div className="address-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setShowModal(false); }}>
          <div className="address-modal" role="dialog" aria-modal="true" aria-labelledby="add-address-title">
            <button className="address-modal-close" type="button" aria-label="Close address form" onClick={() => setShowModal(false)}>×</button>
            <h3 id="add-address-title">Add new address</h3>
            <form className="address-form" onSubmit={form.handleSubmit((values) => saveAddress.mutate(values))}>
              <label>Address label<select {...form.register('label', { required: 'Choose a label.' })}><option>Home</option><option>Work</option><option>Other</option></select></label>
              {(['name', 'street', 'city', 'zipCode'] as const).map((field) => (
                <label key={field}>{field === 'zipCode' ? 'Postal code' : field[0].toUpperCase() + field.slice(1)}<input {...form.register(field, { required: 'This field is required.' })} />{form.formState.errors[field] && <small className="profile-error">{form.formState.errors[field]?.message}</small>}</label>
              ))}
              <label>Country<select {...form.register('country', { required: true })}>{countries.map((country) => <option key={country}>{country}</option>)}</select></label>
              <label>Default address<select {...form.register('isDefault')}><option value="false">Not default</option><option value="true">Set as default</option></select></label>
              {saveAddress.isError && <p className="profile-error">We could not save this address. Please try again.</p>}
              <button className="profile-primary-button" disabled={saveAddress.isPending} type="submit">{saveAddress.isPending ? 'Saving...' : 'Save address'}</button>
            </form>
          </div>
        </div>
      )}
      {addressData.length === 0 ? <p className="profile-muted">No shipping addresses saved yet.</p> : <div className="address-list">{addressData.map((address) => <article className="address-card" key={address.id}><div><strong>{address.label}{address.isDefault ? ' · Default' : ''}</strong><p>{address.name}<br />{address.street}<br />{address.city}, {address.zipCode}<br />{address.country}</p></div><button type="button" className="profile-danger-button" disabled={deleteAddress.isPending} onClick={() => deleteAddress.mutate(address.id)}>Delete</button></article>)}</div>}
    </section>
  );
}

export default ShippingAddressSection;
